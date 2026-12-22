"""Rootless Podman lifecycle. Test instances never use development settings."""

import secrets
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

from aegis.config import LOCAL, Database
from pydantic import SecretStr

IMAGE = "docker.io/library/postgres:17"
DEV = "aegis-mesh-pg17"
LABEL = "io.aegis.mesh.postgres"


def podman(*args: str, stdin: str | None = None) -> str:
    return subprocess.run(
        ["podman", *args],
        input=stdin,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL if stdin else None,
        text=True,
        check=True,
        timeout=120,
    ).stdout.strip()


def exists(kind: str, name: str) -> bool:
    code = subprocess.run(["podman", kind, "exists", name], check=False).returncode
    if code not in (0, 1):
        raise RuntimeError("Podman unavailable")
    return code == 0


def credential(path: Path) -> str:
    if not path.exists():
        with path.open("x") as output:
            path.chmod(0o600)
            output.write(secrets.token_hex(32))
    value = path.read_text().strip()
    if len(value) != 64 or any(c not in "0123456789abcdef" for c in value):
        raise ValueError("Invalid local credential")
    return value


@dataclass
class Cluster:
    name: str
    directory: Path

    @property
    def development(self) -> bool:
        return self.name == DEV

    def verify(self) -> None:
        label = podman(
            "inspect",
            "--format",
            '{{index .Config.Labels "io.aegis.mesh.postgres"}}',
            self.name,
        )
        if label != str(self.directory.resolve()):
            raise RuntimeError("Unrelated container name collision")

    def stop(self) -> None:
        self.verify()
        podman("stop", self.name)

    def remove_test(self) -> None:
        if not self.name.startswith("aegis-test-"):
            raise RuntimeError("Only disposable clusters can be removed")
        self.verify()
        podman("rm", "--force", "--volumes", self.name)

    def start(self) -> Database:
        if podman("info", "--format", "{{.Host.Security.Rootless}}") != "true":
            raise RuntimeError("Rootless Podman required")
        self.directory.mkdir(mode=0o700, exist_ok=True)
        if self.directory.is_symlink() or self.directory.stat().st_mode & 0o077:
            raise PermissionError("Database credential directory must be private")
        database = "aegis_dev" if self.development else "aegis_test"
        if exists("container", self.name):
            self.verify()
            podman("start", self.name)
        else:
            volume = []
            if self.development:
                name = DEV + "-data"
                if not exists("volume", name):
                    podman(
                        "volume",
                        "create",
                        "--label",
                        f"{LABEL}={self.directory.resolve()}",
                        name,
                    )
                if podman(
                    "volume",
                    "inspect",
                    "--format",
                    '{{index .Labels "io.aegis.mesh.postgres"}}',
                    name,
                ) != str(self.directory.resolve()):
                    raise RuntimeError("Unrelated volume name collision")
                volume = ["-v", name + ":/var/lib/postgresql/data:Z"]
            admin = self.directory / "bootstrap"
            credential(admin)
            # Readable by the container postgres UID inside a private parent.
            admin.chmod(0o444)
            binding = "55432" if self.development else ""
            podman(
                "run",
                "-d",
                "--name",
                self.name,
                "--label",
                f"{LABEL}={self.directory.resolve()}",
                "-p",
                f"127.0.0.1:{binding}:5432",
                *volume,
                "-v",
                f"{admin.resolve()}:/run/aegis-password:ro,Z",
                "-e",
                "POSTGRES_PASSWORD_FILE=/run/aegis-password",
                "-e",
                f"POSTGRES_DB={database}",
                IMAGE,
                "-c",
                "log_min_error_statement=panic",
                "-c",
                "log_parameter_max_length_on_error=0",
            )
        for _ in range(60):
            try:
                podman(
                    "exec",
                    self.name,
                    "pg_isready",
                    "-h",
                    "127.0.0.1",
                    "-U",
                    "postgres",
                    "-d",
                    database,
                )
                break
            except subprocess.CalledProcessError:
                time.sleep(0.5)
        else:
            raise RuntimeError("PostgreSQL startup timeout")
        port = int(podman("port", self.name, "5432/tcp").split(":")[-1])
        runtime = credential(self.directory / "runtime")
        owner = credential(self.directory / "migration")
        # Only internally generated hex strings are passed on stdin, never argv.
        sql = f"""
        BEGIN;
        DO $$ BEGIN
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='aegis_owner') THEN
            CREATE ROLE aegis_owner LOGIN PASSWORD '{owner}';
            CREATE ROLE aegis_app LOGIN PASSWORD '{runtime}';
            REVOKE ALL ON DATABASE {database} FROM PUBLIC;
            GRANT CONNECT ON DATABASE {database} TO aegis_owner,aegis_app;
            REVOKE ALL ON SCHEMA public FROM PUBLIC;
            GRANT USAGE,CREATE ON SCHEMA public TO aegis_owner;
            GRANT USAGE ON SCHEMA public TO aegis_app;
          END IF;
        END $$;
        COMMIT;
        """
        podman(
            "exec",
            "-i",
            self.name,
            "psql",
            "-X",
            "-q",
            "-v",
            "ON_ERROR_STOP=1",
            "-U",
            "postgres",
            "-d",
            database,
            stdin=sql,
        )
        return Database(port=port, name=database, password=SecretStr(runtime))


development = Cluster(DEV, LOCAL)
