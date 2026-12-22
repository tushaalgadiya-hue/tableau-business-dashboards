"""
Re-calculates every KPI and key insight shown on the two Tableau dashboards, straight from the CSV files.
It is a quick way to check the dashboard numbers without opening Tableau.

    pip install pandas
    python analysis/check_numbers.py
"""
import os
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pd.set_option("display.width", 120)


def pct(x):
    return f"{100 * x:.1f}%"


def title(t):
    print("\n" + t + "\n" + "-" * len(t))


# ------------------------------------------------------------------ Dashboard 1: insurance claims
ins = pd.read_csv(os.path.join(ROOT, "data", "insurance_claims_clean.csv"))
ins["is_fraud"] = (ins["fraud_reported"] == "Y").astype(int)

title("DASHBOARD 1 - INSURANCE CLAIMS & FRAUD")
print(f"Total claim amount : ${ins.total_claim_amount.sum():,}")
print(f"Total claims       : {len(ins):,}")
print(f"Average claim value: ${ins.total_claim_amount.mean():,.0f}")
print(f"Fraud reported     : {ins.is_fraud.sum()} claims ({pct(ins.is_fraud.mean())})")
print(f"Fraud exposure     : ${ins.loc[ins.is_fraud == 1, 'total_claim_amount'].sum():,}  (claim amount of fraud claims)")
print(f"Incident dates     : {ins.incident_date.min()} to {ins.incident_date.max()}")

title("Fraud rate by incident severity (the heat map)")
print(ins.groupby("incident_severity").agg(claims=("is_fraud", "size"), fraud_rate=("is_fraud", "mean"))
      .sort_values("fraud_rate", ascending=False).assign(fraud_rate=lambda d: d.fraud_rate.map(pct)))

title("Claim amount by incident type (the stacked bar)")
print(ins.groupby("incident_type").total_claim_amount.sum().sort_values(ascending=False).map("${:,}".format))

title("Claim composition (the donut)")
parts = ins[["vehicle_claim", "property_claim", "injury_claim"]].sum()
print((parts / parts.sum()).map(pct))

title("Claims and fraud by state (the map and treemap)")
print(ins.groupby("incident_state").agg(claim_amount=("total_claim_amount", "sum"), fraud_rate=("is_fraud", "mean"))
      .sort_values("claim_amount", ascending=False)
      .assign(claim_amount=lambda d: d.claim_amount.map("${:,}".format), fraud_rate=lambda d: d.fraud_rate.map(pct)))

# ------------------------------------------------------------------ Dashboard 2: bank marketing
bank = pd.read_csv(os.path.join(ROOT, "data", "bank_marketing_campaign.csv"))
bank["subscribed"] = (bank["target"] == "yes").astype(int)

title("DASHBOARD 2 - BANK MARKETING CAMPAIGN")
print(f"Customers contacted ('Total Contacts'): {len(bank):,}")
print(f"Calls made in total                   : {bank.numberOfContacts.sum():,}")
print(f"Subscriptions                         : {bank.subscribed.sum():,}")
print(f"Conversion rate                       : {100 * bank.subscribed.mean():.2f}%")
print(f"Average calls per customer            : {bank.numberOfContacts.mean():.2f}")
print(f"Average call duration                 : {bank.duration.mean() / 60:.1f} minutes")

months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
title("Effort vs outcome by month (customers contacted vs conversion)")
m = bank.groupby("month").agg(customers=("subscribed", "size"), conversion=("subscribed", "mean")).reindex(months)
print(m.assign(conversion=m.conversion.map(pct)))

title("Conversion rate by job")
print(bank.groupby("job").agg(customers=("subscribed", "size"), conversion=("subscribed", "mean"))
      .sort_values("conversion", ascending=False).assign(conversion=lambda d: d.conversion.map(pct)))

title("Conversion by result of the previous campaign")
print(bank.groupby("lastCampaignResult").agg(customers=("subscribed", "size"), conversion=("subscribed", "mean"))
      .sort_values("conversion", ascending=False).assign(conversion=lambda d: d.conversion.map(pct)))

title("Conversion by number of calls to the same customer")
bands = pd.cut(bank.numberOfContacts, [0, 1, 2, 3, 5, 10, 1000], labels=["1", "2", "3", "4-5", "6-10", "11+"])
print(bank.groupby(bands, observed=True).subscribed.agg(customers="size", conversion="mean")
      .assign(conversion=lambda d: d.conversion.map(pct)))

title("Conversion by account balance")
bal = pd.cut(bank.accountBalance, [-1e9, 0, 500, 2000, 1e9], labels=["0 or less", "1-500", "501-2000", "over 2000"])
print(bank.groupby(bal, observed=True).subscribed.agg(customers="size", conversion="mean")
      .assign(conversion=lambda d: d.conversion.map(pct)))
