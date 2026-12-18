"""saas_organizations_and_email

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-12-16 23:00:00.000000

Adds multi-tenant SaaS Organization isolation (`organizations` table and
`organization_id` FKs on users, driving_sessions, safety_alerts, billing_invoices)
plus `must_change_password` on users, and backfills existing rows into a default org.
"""
from typing import Sequence, Union
from datetime import datetime, timezone

from alembic import op
import sqlalchemy as sa


revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DEFAULT_ORG_ID = 'ORG-DEFAULT01'
DEFAULT_ORG_NAME = 'DriveGuard Default Fleet'


def _has_table(insp: sa.Inspector, table_name: str) -> bool:
    return table_name in insp.get_table_names()


def _has_column(insp: sa.Inspector, table_name: str, col_name: str) -> bool:
    return any(c["name"] == col_name for c in insp.get_columns(table_name))


def _has_index(insp: sa.Inspector, table_name: str, index_name: str) -> bool:
    return any(ix["name"] == index_name for ix in insp.get_indexes(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    # 1. Create organizations table
    if not _has_table(insp, 'organizations'):
        op.create_table(
            'organizations',
            sa.Column('id', sa.String(length=50), nullable=False),
            sa.Column('name', sa.String(length=120), nullable=False),
            sa.Column('plan_tier', sa.String(length=20), nullable=False, server_default='free'),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint('id'),
        )

    # Refresh inspector after table creation
    insp = sa.inspect(bind)

    # 2. Add organization_id + must_change_password to users
    if _has_table(insp, 'users'):
        if not _has_column(insp, 'users', 'organization_id'):
            op.add_column('users', sa.Column('organization_id', sa.String(length=50), nullable=True))
        if not _has_column(insp, 'users', 'must_change_password'):
            op.add_column(
                'users',
                sa.Column('must_change_password', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            )
        if not _has_index(insp, 'users', 'ix_users_organization_id'):
            op.create_index('ix_users_organization_id', 'users', ['organization_id'], unique=False)

    # 3. Add organization_id to driving_sessions
    if _has_table(insp, 'driving_sessions'):
        if not _has_column(insp, 'driving_sessions', 'organization_id'):
            op.add_column('driving_sessions', sa.Column('organization_id', sa.String(length=50), nullable=True))
        if not _has_index(insp, 'driving_sessions', 'ix_driving_sessions_organization_id'):
            op.create_index('ix_driving_sessions_organization_id', 'driving_sessions', ['organization_id'], unique=False)

    # 4. Add organization_id to safety_alerts
    if _has_table(insp, 'safety_alerts'):
        if not _has_column(insp, 'safety_alerts', 'organization_id'):
            op.add_column('safety_alerts', sa.Column('organization_id', sa.String(length=50), nullable=True))
        if not _has_index(insp, 'safety_alerts', 'ix_safety_alerts_organization_id'):
            op.create_index('ix_safety_alerts_organization_id', 'safety_alerts', ['organization_id'], unique=False)

    # 5. Add organization_id to billing_invoices
    if _has_table(insp, 'billing_invoices'):
        if not _has_column(insp, 'billing_invoices', 'organization_id'):
            op.add_column('billing_invoices', sa.Column('organization_id', sa.String(length=50), nullable=True))
        if not _has_index(insp, 'billing_invoices', 'ix_billing_invoices_organization_id'):
            op.create_index('ix_billing_invoices_organization_id', 'billing_invoices', ['organization_id'], unique=False)

    # 6. Seed default organization and backfill existing unattached rows
    now_utc = datetime.now(timezone.utc)
    existing_org = bind.execute(
        sa.text("SELECT id FROM organizations WHERE id = :oid"),
        {"oid": DEFAULT_ORG_ID},
    ).fetchone()
    if not existing_org:
        bind.execute(
            sa.text(
                "INSERT INTO organizations (id, name, plan_tier, created_at, updated_at) "
                "VALUES (:id, :name, 'pro', :now, :now)"
            ),
            {"id": DEFAULT_ORG_ID, "name": DEFAULT_ORG_NAME, "now": now_utc},
        )

    for tbl in ('users', 'driving_sessions', 'safety_alerts', 'billing_invoices'):
        if _has_table(insp, tbl):
            bind.execute(
                sa.text(f"UPDATE {tbl} SET organization_id = :oid WHERE organization_id IS NULL"),
                {"oid": DEFAULT_ORG_ID},
            )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    for tbl in ('billing_invoices', 'safety_alerts', 'driving_sessions', 'users'):
        if _has_table(insp, tbl) and _has_index(insp, tbl, f'ix_{tbl}_organization_id'):
            op.drop_index(f'ix_{tbl}_organization_id', table_name=tbl)
    if _has_table(insp, 'organizations'):
        op.drop_table('organizations')
