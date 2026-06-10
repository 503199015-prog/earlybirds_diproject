"""
Preprocess simulation_data CSV files into frontend-friendly CSVs
Run: python scripts/preprocess_to_csv.py
"""
import csv
import os
from pathlib import Path
from datetime import datetime, timedelta
import random

random.seed(42)

DATA_DIR = Path(__file__).parent.parent.parent / "simulation_data/generated_datasets_sdv_SMALL"
OUT_DIR = Path(__file__).parent.parent / "public/data"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def read_csv(filename):
    path = DATA_DIR / filename
    with open(path, 'r', encoding='utf-8', newline='') as f:
        reader = csv.DictReader(f)
        return list(reader)


def write_csv(filename, rows, fieldnames):
    path = OUT_DIR / filename
    with open(path, 'w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    print(f"  {filename} ({len(rows)} rows)")


print("Preprocessing simulation data to CSV...\n")

# 1. Products (copy)
products = read_csv('products.csv')
product_map = {p['sku_id']: p for p in products}
write_csv('products.csv', products, products[0].keys())

# 2. Customers (copy)
customers = read_csv('customers.csv')
write_csv('customers.csv', customers, customers[0].keys())

# 3. Warehouses (copy)
warehouses = read_csv('warehouses.csv')
write_csv('warehouses.csv', warehouses, warehouses[0].keys())

# 4. Terminal Inventory (copy)
terminal_inventory = read_csv('terminal_inventory.csv')
write_csv('terminal_inventory.csv', terminal_inventory, terminal_inventory[0].keys())

# 5. Inventory Batches -> summary
inventory_batches = read_csv('inventory_batches.csv')
inv_summary = {}
for b in inventory_batches:
    key = (b['sku_id'], b['warehouse_id'])
    if key not in inv_summary:
        inv_summary[key] = {
            'sku_id': b['sku_id'],
            'warehouse_id': b['warehouse_id'],
            'total_qty': 0,
            'reserved_qty': 0,
            'batches': 0,
            'near_expiry_qty': 0,
            'expired_qty': 0,
            'min_days_to_expiry': float('inf'),
        }
    s = inv_summary[key]
    s['total_qty'] += int(b['quantity_available'])
    s['reserved_qty'] += int(b['quantity_reserved'])
    s['batches'] += 1
    if b.get('quality_status') == 'near_expiry':
        s['near_expiry_qty'] += int(b['quantity_available'])
    if b.get('quality_status') == 'expired':
        s['expired_qty'] += int(b['quantity_available'])
    dte = float(b['days_to_expiry']) if b.get('days_to_expiry') else float('inf')
    if dte < s['min_days_to_expiry']:
        s['min_days_to_expiry'] = dte

inv_summary_rows = []
for s in inv_summary.values():
    row = dict(s)
    if row['min_days_to_expiry'] == float('inf'):
        row['min_days_to_expiry'] = ''
    else:
        row['min_days_to_expiry'] = int(row['min_days_to_expiry'])
    inv_summary_rows.append(row)

write_csv('inventory_batches_summary.csv', inv_summary_rows,
          ['sku_id', 'warehouse_id', 'total_qty', 'reserved_qty', 'batches',
           'near_expiry_qty', 'expired_qty', 'min_days_to_expiry'])

# 6. Historical Sales -> aggregated CSVs
print("\nProcessing historical_sales.csv (this may take a moment)...")
sales = read_csv('historical_sales.csv')

sku_daily = {}       # {sku_id: {date: {...}}}
category_monthly = {} # {category: {year_month: {...}}}
customer_type_monthly = {} # {customer_type: {category: {year_month: {...}}}}
region_monthly = {}  # {region: {year_month: {...}}}
sku_monthly = {}     # {sku_id: {year_month: {...}}}

for row in sales:
    date = row['date']
    sku_id = row['sku_id']
    customer_type = row['customer_type']
    region = row['region']
    units = int(float(row['units_sold']))
    revenue = float(row['sales_revenue_rmb'])
    stockout = row['stockout_flag'].lower() == 'true'
    promotion = row['promotion_flag'].lower() == 'true'
    year_month = date[:7]
    category = product_map.get(sku_id, {}).get('category', 'Unknown')

    # sku_daily
    if sku_id not in sku_daily:
        sku_daily[sku_id] = {}
    if date not in sku_daily[sku_id]:
        sku_daily[sku_id][date] = {
            'sku_id': sku_id,
            'date': date,
            'units': 0,
            'revenue': 0.0,
            'stockout_count': 0,
            'promotion_count': 0,
            'order_count': 0,
        }
    d = sku_daily[sku_id][date]
    d['units'] += units
    d['revenue'] += revenue
    if stockout:
        d['stockout_count'] += 1
    if promotion:
        d['promotion_count'] += 1
    d['order_count'] += 1

    # category_monthly
    if category not in category_monthly:
        category_monthly[category] = {}
    if year_month not in category_monthly[category]:
        category_monthly[category][year_month] = {
            'category': category,
            'year_month': year_month,
            'units': 0,
            'revenue': 0.0,
            'orders': 0,
        }
    cm = category_monthly[category][year_month]
    cm['units'] += units
    cm['revenue'] += revenue
    cm['orders'] += 1

    # customer_type_monthly
    if customer_type not in customer_type_monthly:
        customer_type_monthly[customer_type] = {}
    if category not in customer_type_monthly[customer_type]:
        customer_type_monthly[customer_type][category] = {}
    if year_month not in customer_type_monthly[customer_type][category]:
        customer_type_monthly[customer_type][category][year_month] = {
            'customer_type': customer_type,
            'category': category,
            'year_month': year_month,
            'units': 0,
            'revenue': 0.0,
        }
    ctm = customer_type_monthly[customer_type][category][year_month]
    ctm['units'] += units
    ctm['revenue'] += revenue

    # region_monthly
    if region not in region_monthly:
        region_monthly[region] = {}
    if year_month not in region_monthly[region]:
        region_monthly[region][year_month] = {
            'region': region,
            'year_month': year_month,
            'units': 0,
            'revenue': 0.0,
        }
    rm = region_monthly[region][year_month]
    rm['units'] += units
    rm['revenue'] += revenue

    # sku_monthly
    if sku_id not in sku_monthly:
        sku_monthly[sku_id] = {}
    if year_month not in sku_monthly[sku_id]:
        sku_monthly[sku_id][year_month] = {
            'sku_id': sku_id,
            'year_month': year_month,
            'units': 0,
            'revenue': 0.0,
        }
    sm = sku_monthly[sku_id][year_month]
    sm['units'] += units
    sm['revenue'] += revenue

# Write aggregated CSVs
sku_daily_rows = []
for sku in sku_daily.values():
    for row in sorted(sku.values(), key=lambda x: x['date']):
        row['revenue'] = round(row['revenue'], 2)
        sku_daily_rows.append(row)
write_csv('sku_daily.csv', sku_daily_rows,
          ['sku_id', 'date', 'units', 'revenue', 'stockout_count', 'promotion_count', 'order_count'])

category_monthly_rows = []
for cat in category_monthly.values():
    for row in sorted(cat.values(), key=lambda x: x['year_month']):
        row['revenue'] = round(row['revenue'], 2)
        category_monthly_rows.append(row)
write_csv('category_monthly.csv', category_monthly_rows,
          ['category', 'year_month', 'units', 'revenue', 'orders'])

customer_type_monthly_rows = []
for ct in customer_type_monthly.values():
    for cat in ct.values():
        for row in sorted(cat.values(), key=lambda x: x['year_month']):
            row['revenue'] = round(row['revenue'], 2)
            customer_type_monthly_rows.append(row)
write_csv('customer_type_monthly.csv', customer_type_monthly_rows,
          ['customer_type', 'category', 'year_month', 'units', 'revenue'])

region_monthly_rows = []
for reg in region_monthly.values():
    for row in sorted(reg.values(), key=lambda x: x['year_month']):
        row['revenue'] = round(row['revenue'], 2)
        region_monthly_rows.append(row)
write_csv('region_monthly.csv', region_monthly_rows,
          ['region', 'year_month', 'units', 'revenue'])

sku_monthly_rows = []
for sku in sku_monthly.values():
    for row in sorted(sku.values(), key=lambda x: x['year_month']):
        row['revenue'] = round(row['revenue'], 2)
        sku_monthly_rows.append(row)
write_csv('sku_monthly.csv', sku_monthly_rows,
          ['sku_id', 'year_month', 'units', 'revenue'])

# 7. Epidemiology data
regions_list = sorted(region_monthly.keys())
epidemiology = []
start = datetime(2024, 6, 1)
for i in range(730):
    d = start + timedelta(days=i)
    ds = d.strftime('%Y-%m-%d')
    month = d.month - 1
    if month >= 10 or month <= 2:
        flu_base = 0.6 + (0.4 if month in [0, 11] else 0.2)
    else:
        flu_base = 0.05 + 0.05 * (month / 12)
    for region in regions_list:
        rf = 0.7 + random.random() * 0.6
        epidemiology.append({
            'date': ds,
            'region': region,
            'flu_index': round(flu_base * rf, 2),
            'covid_index': round(0.1 + random.random() * 0.15, 2),
            'respiratory_index': round((flu_base * 0.8 + 0.1) * rf, 2),
        })
write_csv('epidemiology.csv', epidemiology,
          ['date', 'region', 'flu_index', 'covid_index', 'respiratory_index'])

# 8. Policies
policies = [
    {'policy_id': 'vbp_2025', 'name': '第七批国家集采', 'name_en': '7th VBP Procurement',
     'effective_date': '2025-07-01', 'affected_categories': 'Western_Medicine',
     'price_cut_pct': 0.51, 'demand_shift_hospital': 1.35, 'demand_shift_pharmacy': 0.75},
    {'policy_id': 'nrdl_2024', 'name': '2024医保目录调整', 'name_en': '2024 NRDL Update',
     'effective_date': '2025-01-01', 'affected_categories': 'Western_Medicine;TCM',
     'price_cut_pct': 0.15, 'demand_shift_hospital': 1.15, 'demand_shift_pharmacy': 1.10},
    {'policy_id': 'drg_2025', 'name': 'DRG/DIP全面推广', 'name_en': 'DRG/DIP Expansion',
     'effective_date': '2025-04-01', 'affected_categories': 'Western_Medicine;Medical_Devices',
     'price_cut_pct': 0.08, 'demand_shift_hospital': 0.95, 'demand_shift_pharmacy': 1.20},
]
write_csv('policies.csv', policies,
          ['policy_id', 'name', 'name_en', 'effective_date', 'affected_categories',
           'price_cut_pct', 'demand_shift_hospital', 'demand_shift_pharmacy'])

print(f"\nAll CSVs written to {OUT_DIR}")
