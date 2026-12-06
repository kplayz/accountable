"""Alembic runs this file each time migrate.py runs the migrations.

On a database, it works on the connection migrate.py gives it and inside that connection's
transaction, so the migrations, the record of them and the sample data commit or roll back
together. Offline, it writes the SQL for a dialect instead, so the tests can read Postgres's SQL
without a server (Risk 16).
"""

from alembic import context

from backend.db import metadata

config = context.config

if context.is_offline_mode():
    context.configure(
        dialect_name=config.attributes["dialect_name"],
        literal_binds=True,
        target_metadata=metadata,
        render_as_batch=True,
    )
else:
    context.configure(
        connection=config.attributes["connection"],
        target_metadata=metadata,
        render_as_batch=True,
    )

with context.begin_transaction():
    context.run_migrations()
