-- =============================================================================
-- Maison Sole - database schema (PostgreSQL 15+ / Supabase)
-- Safe to run more than once. Run in the Supabase SQL editor, or let the app
-- apply it automatically on first start (npm run db:setup does the same).
-- All money columns are NUMERIC(12,2). Prices are stored in PKR (base currency);
-- orders additionally store the currency they were charged in.
-- =============================================================================

create table if not exists settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  integer
);

create table if not exists users (
  id               serial primary key,
  email            text not null,
  full_name        text not null,
  mobile           text not null,
  password_hash    text not null,
  region           text not null check (region in ('PK','UK')),
  role             text not null default 'customer'
                   check (role in ('customer','order_handler','warehouse','admin')),
  email_verified   boolean not null default false,
  failed_attempts  integer not null default 0,
  locked_until     timestamptz,
  store_credit_pkr numeric(12,2) not null default 0 check (store_credit_pkr >= 0),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);
create unique index if not exists users_email_uq on users (lower(email));

create table if not exists auth_tokens (
  token       text primary key,                 -- sha-256 of the emailed token
  user_id     integer not null references users(id) on delete cascade,
  purpose     text not null check (purpose in ('verify_email','reset_password')),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists addresses (
  id              serial primary key,
  user_id         integer not null references users(id) on delete cascade,
  label           text not null default 'Home',
  recipient_name  text not null,
  phone           text not null,
  line1           text not null,
  line2           text,
  city            text not null,
  province        text,                          -- required for Pakistan
  postcode        text,                          -- required for UK
  country         text not null check (country in ('PK','UK')),
  is_default      boolean not null default false,
  created_at      timestamptz not null default now()
);
create index if not exists addresses_user_idx on addresses (user_id);

create table if not exists categories (
  id          serial primary key,
  slug        text not null unique,
  name        text not null,
  description text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true
);

create table if not exists subcategories (
  id           serial primary key,
  category_id  integer not null references categories(id) on delete cascade,
  slug         text not null,
  name         text not null,
  sort_order   integer not null default 0,
  unique (category_id, slug)
);

create table if not exists products (
  id               serial primary key,
  code             text not null unique,
  slug             text not null unique,
  name             text not null,
  category_id      integer not null references categories(id),
  subcategory_id   integer not null references subcategories(id),
  description      text not null default '',
  price_pkr        numeric(12,2) not null check (price_pkr > 0),
  sale_price_pkr   numeric(12,2) check (sale_price_pkr is null or (sale_price_pkr > 0 and sale_price_pkr < price_pkr)),
  material         text,
  image_url        text,                         -- optional photo; otherwise generated artwork is used
  is_returnable    boolean not null default true, -- false for pierced jewellery (A13)
  status           text not null default 'active' check (status in ('active','hidden','discontinued')),
  created_at       timestamptz not null default now()
);
create index if not exists products_cat_idx on products (category_id, subcategory_id);

create table if not exists variants (
  id              serial primary key,
  product_id      integer not null references products(id) on delete cascade,
  sku             text not null unique,
  size            text,                          -- e.g. "UK 5", "M"
  colour          text not null,
  colour_hex      text not null default '#222222',
  colour_family   text not null default 'neutral',
  material        text,
  stock_on_hand   integer not null default 0 check (stock_on_hand >= 0),
  stock_reserved  integer not null default 0 check (stock_reserved >= 0),
  status          text not null default 'active' check (status in ('active','hidden','discontinued')),
  created_at      timestamptz not null default now()
);
create index if not exists variants_product_idx on variants (product_id);

-- One row per stock movement: full audit trail (A12)
create table if not exists stock_movements (
  id               bigserial primary key,
  variant_id       integer not null references variants(id) on delete cascade,
  event            text not null,                -- order_placed, order_confirmed, ...
  delta_on_hand    integer not null default 0,
  delta_reserved   integer not null default 0,
  on_hand_after    integer not null,
  reserved_after   integer not null,
  reason           text,
  order_no         text,
  actor_user_id    integer,
  actor_label      text not null,                -- staff name or system process
  created_at       timestamptz not null default now()
);
create index if not exists stock_mov_variant_idx on stock_movements (variant_id, created_at desc);

create table if not exists cart_items (
  user_id         integer not null references users(id) on delete cascade,
  variant_id      integer not null references variants(id) on delete cascade,
  qty             integer not null check (qty > 0),
  price_seen_pkr  numeric(12,2) not null,
  updated_at      timestamptz not null default now(),
  primary key (user_id, variant_id)
);

create table if not exists wishlist (
  user_id     integer not null references users(id) on delete cascade,
  product_id  integer not null references products(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists promo_codes (
  id                  serial primary key,
  code                text not null unique,
  kind                text not null check (kind in ('percentage','fixed')),
  value               numeric(12,2) not null check (value > 0),   -- percent, or PKR amount
  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  min_spend_pkr       numeric(12,2) not null default 0,
  usage_limit         integer,
  per_customer_limit  integer,
  is_active           boolean not null default true
);

create table if not exists exchange_rates (
  id            serial primary key,
  pkr_per_gbp   numeric(12,4) not null check (pkr_per_gbp > 0),
  source        text not null,
  fetched_at    timestamptz not null default now()
);

create table if not exists checkout_sessions (
  id           text primary key,
  user_id      integer not null references users(id) on delete cascade,
  currency     text not null check (currency in ('PKR','GBP')),
  pkr_per_gbp  numeric(12,4),
  locked_at    timestamptz not null default now(),
  expires_at   timestamptz not null
);

create table if not exists order_counters (
  day  date primary key,
  n    integer not null
);

create table if not exists orders (
  id                 serial primary key,
  order_no           text not null unique,         -- MS-YYYYMMDD-NNNN
  user_id            integer not null references users(id),
  status             text not null,
  currency           text not null check (currency in ('PKR','GBP')),
  country            text not null check (country in ('PK','UK')),
  pkr_per_gbp        numeric(12,4),
  loyalty_tier       text not null default 'Bronze',
  loyalty_pct        numeric(5,2) not null default 0,
  full_price_goods   numeric(12,2) not null,
  sale_savings       numeric(12,2) not null default 0,
  bundle_discount    numeric(12,2) not null default 0,
  loyalty_discount   numeric(12,2) not null default 0,
  promo_code         text,
  promo_discount     numeric(12,2) not null default 0,
  goods_total        numeric(12,2) not null,       -- after discounts
  delivery_fee       numeric(12,2) not null default 0,
  cod_fee            numeric(12,2) not null default 0,
  total              numeric(12,2) not null,
  tax_rate           numeric(5,2) not null,
  tax_amount         numeric(12,2) not null,
  payment_method     text not null check (payment_method in ('card','cod','bank_transfer')),
  payment_status     text not null default 'pending'
                     check (payment_status in ('pending','paid','cod_pending','cod_collected','refund_due','refunded','failed')),
  card_token         text,                          -- gateway token only
  card_last4         text,
  card_brand         text,
  contact_name       text not null,
  contact_email      text not null,
  contact_phone      text not null,
  address            jsonb not null,
  placed_at          timestamptz not null default now(),
  confirm_deadline   timestamptz not null,
  payment_due_at     timestamptz,
  confirmed_at       timestamptz,
  delivered_at       timestamptz,
  courier            text,
  tracking_no        text,
  delivery_attempts  integer not null default 0,
  not_delivered_reason text,
  cancel_reason      text,
  cancelled_by       text,
  invoice_printed    boolean not null default false,
  updated_at         timestamptz not null default now()
);
create index if not exists orders_user_idx   on orders (user_id, placed_at desc);
create index if not exists orders_status_idx on orders (status, placed_at desc);

create table if not exists order_items (
  id               serial primary key,
  order_id         integer not null references orders(id) on delete cascade,
  variant_id       integer not null references variants(id),
  product_id       integer not null references products(id),
  sku              text not null,
  name             text not null,
  category_slug    text not null,
  subcategory_slug text not null,
  colour           text not null,
  size             text,
  qty              integer not null check (qty > 0),
  price_pkr        numeric(12,2) not null,          -- snapshot of the PKR list price at order time
  sale_pkr         numeric(12,2),                   -- snapshot of the PKR sale price (null = full price)
  list_unit        numeric(12,2) not null,          -- full-price unit in order currency
  unit_price       numeric(12,2) not null,          -- effective unit (sale price if on sale)
  is_sale          boolean not null default false,
  line_total       numeric(12,2) not null,
  discount_alloc   numeric(12,2) not null default 0,-- share of bundle/loyalty/promo discounts
  returnable       boolean not null default true,
  picked           boolean not null default false
);
create index if not exists order_items_order_idx on order_items (order_id);
create index if not exists order_items_product_idx on order_items (product_id);
create index if not exists variants_product_status_idx on variants (product_id, status);
create index if not exists cart_items_user_idx on cart_items (user_id, updated_at);
create index if not exists wishlist_user_idx on wishlist (user_id);
create index if not exists products_status_idx on products (status, created_at desc);

create table if not exists order_status_history (
  id             bigserial primary key,
  order_id       integer not null references orders(id) on delete cascade,
  from_status    text,
  to_status      text not null,
  actor_user_id  integer,
  actor_label    text not null,
  note           text,
  created_at     timestamptz not null default now()
);
create index if not exists osh_order_idx on order_status_history (order_id, created_at);

create table if not exists contact_attempts (
  id             serial primary key,
  order_id       integer not null references orders(id) on delete cascade,
  attempted_at   timestamptz not null default now(),
  method         text not null check (method in ('phone','email','sms')),
  outcome        text not null check (outcome in ('confirmed','amended','cancelled_by_customer','no_response')),
  notes          text,
  staff_user_id  integer references users(id)
);

create table if not exists returns (
  id             serial primary key,
  order_id       integer not null references orders(id) on delete cascade,
  status         text not null default 'requested' check (status in ('requested','received','refunded','rejected')),
  reason_code    text not null check (reason_code in ('faulty','incorrect','size','changed_mind','other')),
  reason_text    text,
  resolution     text not null default 'refund' check (resolution in ('refund','exchange','store_credit')),
  requested_at   timestamptz not null default now(),
  received_at    timestamptz,
  refunded_at    timestamptz,
  refund_amount  numeric(12,2),
  refund_method  text,
  processed_by   integer references users(id)
);

create table if not exists return_items (
  id             serial primary key,
  return_id      integer not null references returns(id) on delete cascade,
  order_item_id  integer not null references order_items(id),
  qty            integer not null check (qty > 0),
  condition      text check (condition in ('resellable','damaged'))
);

create table if not exists payment_events (
  id          bigserial primary key,
  order_id    integer not null references orders(id) on delete cascade,
  kind        text not null,                     -- authorised, bank_received, cod_collected, refund, store_credit
  amount      numeric(12,2) not null,
  currency    text not null,
  reference   text,
  actor_label text not null,
  created_at  timestamptz not null default now()
);

create table if not exists notifications (
  id          bigserial primary key,
  audience    text not null check (audience in ('customer','staff')),
  user_id     integer references users(id) on delete set null,
  channel     text not null check (channel in ('email','sms','in_app')),
  recipient   text,
  subject     text,
  body        text not null,
  order_no    text,
  status      text not null default 'sent',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notif_audience_idx on notifications (audience, created_at desc);

create table if not exists error_logs (
  id          bigserial primary key,
  level       text not null default 'error',
  message     text not null,
  stack       text,
  route       text,
  method      text,
  user_id     integer,
  request_id  text,
  context     jsonb,
  source      text not null default 'server',
  created_at  timestamptz not null default now()
);

create table if not exists promo_redemptions (
  id          serial primary key,
  promo_id    integer not null references promo_codes(id) on delete cascade,
  user_id     integer not null references users(id),
  order_id    integer not null references orders(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- Supabase exposes the public schema through its Data API. The application talks to
-- Postgres directly with a server-side connection string, so we switch row level
-- security on (with no policies) to make the tables unreachable through the public
-- anon / authenticated API keys.
do $$
declare t text;
begin
  foreach t in array array[
    'settings','users','auth_tokens','addresses','categories','subcategories','products','variants',
    'stock_movements','cart_items','wishlist','promo_codes','exchange_rates','checkout_sessions',
    'order_counters','orders','order_items','order_status_history','contact_attempts','returns',
    'return_items','payment_events','notifications','error_logs','promo_redemptions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
