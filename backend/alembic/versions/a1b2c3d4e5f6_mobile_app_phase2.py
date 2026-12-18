"""mobile_app_phase2

Revision ID: a1b2c3d4e5f6
Revises: 59984c102347
Create Date: 2026-12-08 16:25:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = '59984c102347'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(insp: sa.Inspector, table_name: str) -> bool:
    return table_name in insp.get_table_names()


def _has_column(insp: sa.Inspector, table_name: str, col_name: str) -> bool:
    return any(c["name"] == col_name for c in insp.get_columns(table_name))


def _has_index(insp: sa.Inspector, table_name: str, index_name: str) -> bool:
    return any(ix["name"] == index_name for ix in insp.get_indexes(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    # 1. users extensions
    if _has_table(insp, 'users'):
        if not _has_column(insp, 'users', 'phone'):
            op.add_column('users', sa.Column('phone', sa.String(length=32), nullable=True))
        if not _has_column(insp, 'users', 'oauth_provider'):
            op.add_column('users', sa.Column('oauth_provider', sa.String(length=20), nullable=True))
        if not _has_column(insp, 'users', 'oauth_sub'):
            op.add_column('users', sa.Column('oauth_sub', sa.String(length=255), nullable=True))
        if not _has_index(insp, 'users', 'ix_users_oauth_sub'):
            op.create_index('ix_users_oauth_sub', 'users', ['oauth_sub'], unique=False)

    # 2. refresh_tokens extensions
    if _has_table(insp, 'refresh_tokens'):
        if not _has_column(insp, 'refresh_tokens', 'device_id'):
            op.add_column('refresh_tokens', sa.Column('device_id', sa.String(length=128), nullable=False, server_default='default'))
        if not _has_column(insp, 'refresh_tokens', 'platform'):
            op.add_column('refresh_tokens', sa.Column('platform', sa.String(length=20), nullable=False, server_default='web'))
        if not _has_index(insp, 'refresh_tokens', 'ix_refresh_tokens_device_id'):
            op.create_index('ix_refresh_tokens_device_id', 'refresh_tokens', ['device_id'], unique=False)

    # 3. driving_sessions extensions
    if _has_table(insp, 'driving_sessions'):
        if not _has_column(insp, 'driving_sessions', 'client_uuid'):
            op.add_column('driving_sessions', sa.Column('client_uuid', sa.String(length=128), nullable=True))
        if not _has_column(insp, 'driving_sessions', 'lifecycle_state'):
            op.add_column('driving_sessions', sa.Column('lifecycle_state', sa.String(length=20), nullable=False, server_default='active'))
        if not _has_column(insp, 'driving_sessions', 'safety_state'):
            op.add_column('driving_sessions', sa.Column('safety_state', sa.String(length=20), nullable=False, server_default='normal'))
        if not _has_index(insp, 'driving_sessions', 'ix_driving_sessions_client_uuid'):
            op.create_index('ix_driving_sessions_client_uuid', 'driving_sessions', ['client_uuid'], unique=True)

    # 4. safety_alerts extensions
    if _has_table(insp, 'safety_alerts'):
        if not _has_column(insp, 'safety_alerts', 'client_uuid'):
            op.add_column('safety_alerts', sa.Column('client_uuid', sa.String(length=128), nullable=True))
        if not _has_column(insp, 'safety_alerts', 'driver_acknowledged_at'):
            op.add_column('safety_alerts', sa.Column('driver_acknowledged_at', sa.DateTime(timezone=True), nullable=True))
        if not _has_column(insp, 'safety_alerts', 'admin_triage_status'):
            op.add_column('safety_alerts', sa.Column('admin_triage_status', sa.String(length=20), nullable=False, server_default='pending'))
        if not _has_column(insp, 'safety_alerts', 'triage_note'):
            op.add_column('safety_alerts', sa.Column('triage_note', sa.Text(), nullable=True))
        if not _has_index(insp, 'safety_alerts', 'ix_safety_alerts_client_uuid'):
            op.create_index('ix_safety_alerts_client_uuid', 'safety_alerts', ['client_uuid'], unique=True)

    # 5. New tables
    if not _has_table(insp, 'consent_records'):
        op.create_table(
            'consent_records',
            sa.Column('id', sa.String(length=50), nullable=False),
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('policy_version', sa.String(length=40), nullable=False),
            sa.Column('consent_type', sa.String(length=40), nullable=False),
            sa.Column('accepted', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('accepted_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index('ix_consent_records_user_id', 'consent_records', ['user_id'], unique=False)

    if not _has_table(insp, 'driver_preferences'):
        op.create_table(
            'driver_preferences',
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('preset', sa.String(length=20), nullable=False, server_default='balanced'),
            sa.Column('thresholds_json', sa.Text(), nullable=False),
            sa.Column('voice_prompts_enabled', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('chime_volume', sa.Float(), nullable=False, server_default='0.85'),
            sa.Column('haptics_enabled', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('auto_night_mode', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('opt_in_mileage', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('user_id'),
        )

    if not _has_table(insp, 'device_push_tokens'):
        op.create_table(
            'device_push_tokens',
            sa.Column('id', sa.String(length=50), nullable=False),
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('token', sa.String(length=255), nullable=False),
            sa.Column('platform', sa.String(length=20), nullable=False, server_default='ios'),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index('ix_device_push_tokens_user_id', 'device_push_tokens', ['user_id'], unique=False)
        op.create_index('ix_device_push_tokens_token', 'device_push_tokens', ['token'], unique=True)

    if not _has_table(insp, 'password_reset_codes'):
        op.create_table(
            'password_reset_codes',
            sa.Column('id', sa.String(length=50), nullable=False),
            sa.Column('email', sa.String(length=120), nullable=False),
            sa.Column('code_hash', sa.String(length=64), nullable=False),
            sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index('ix_password_reset_codes_email', 'password_reset_codes', ['email'], unique=False)

    if not _has_table(insp, 'plan_entitlements'):
        op.create_table(
            'plan_entitlements',
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('tier', sa.String(length=20), nullable=False, server_default='free'),
            sa.Column('free_trips_used', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('free_trips_limit', sa.Integer(), nullable=False, server_default='10'),
            sa.Column('status_label', sa.String(length=120), nullable=False, server_default='Free Tier (0 of 10 trips used)'),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('user_id'),
        )

    if not _has_table(insp, 'billing_invoices'):
        op.create_table(
            'billing_invoices',
            sa.Column('id', sa.String(length=50), nullable=False),
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('plan_code', sa.String(length=40), nullable=False, server_default='fleet_pro_monthly'),
            sa.Column('amount', sa.Float(), nullable=False, server_default='49.0'),
            sa.Column('currency', sa.String(length=10), nullable=False, server_default='USD'),
            sa.Column('bank_details_json', sa.Text(), nullable=False),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='draft'),
            sa.Column('payment_proof_url', sa.String(length=500), nullable=True),
            sa.Column('transaction_reference', sa.String(length=120), nullable=True),
            sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('verified_by', sa.String(length=50), nullable=True),
            sa.Column('verified_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('rejection_reason', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index('ix_billing_invoices_user_id', 'billing_invoices', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_billing_invoices_user_id', table_name='billing_invoices')
    op.drop_table('billing_invoices')
    op.drop_table('plan_entitlements')
    op.drop_index('ix_password_reset_codes_email', table_name='password_reset_codes')
    op.drop_table('password_reset_codes')
    op.drop_index('ix_device_push_tokens_token', table_name='device_push_tokens')
    op.drop_index('ix_device_push_tokens_user_id', table_name='device_push_tokens')
    op.drop_table('device_push_tokens')
    op.drop_table('driver_preferences')
    op.drop_index('ix_consent_records_user_id', table_name='consent_records')
    op.drop_table('consent_records')
