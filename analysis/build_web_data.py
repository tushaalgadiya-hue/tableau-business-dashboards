"""
Builds web/data.js - the data used by the web version of the dashboards (index.html).

    python analysis/build_web_data.py

Both CSV files are stored column by column, and repeated text (job, state ...) is stored once and
referred to by number. Every row is kept, so the filters on the web dashboards work on the full data,
the same way as in Tableau.
"""
import json
import os
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def codes(series, order=None):
    values = order or sorted(series.dropna().unique().tolist())
    index = {v: i for i, v in enumerate(values)}
    return values, [index[v] for v in series]


ins = pd.read_csv(os.path.join(ROOT, "data", "insurance_claims_clean.csv"))
ins_age = pd.cut(ins.age, [0, 29, 39, 49, 59, 200], labels=["Under 30", "30-39", "40-49", "50-59", "60+"]).astype(str)
day0 = pd.Timestamp("2015-01-01")
I = {"n": len(ins)}
for key, col, order in [("type", ins.incident_type, None), ("sev", ins.incident_severity,
                         ["Major Damage", "Minor Damage", "Total Loss", "Trivial Damage"]),
                        ("state", ins.incident_state, None), ("make", ins.auto_make, None),
                        ("age", ins_age, ["Under 30", "30-39", "40-49", "50-59", "60+"])]:
    I[key + "s"], I[key] = codes(col, order)
I["day"] = ((pd.to_datetime(ins.incident_date) - day0).dt.days).tolist()
I["fraud"] = (ins.fraud_reported == "Y").astype(int).tolist()
for c, k in [("total_claim_amount", "total"), ("injury_claim", "injury"), ("property_claim", "property"),
             ("vehicle_claim", "vehicle")]:
    I[k] = ins[c].astype(int).tolist()

bank = pd.read_csv(os.path.join(ROOT, "data", "bank_marketing_campaign.csv"))
bank_age = pd.cut(bank.age, [0, 25, 35, 45, 55, 60, 200],
                  labels=["18-25", "26-35", "36-45", "46-55", "56-60", "60+"]).astype(str)
months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
B = {"n": len(bank)}
for key, col, order in [("job", bank.job, None), ("marital", bank.maritalStatus, ["divorced", "married", "single"]),
                        ("edu", bank.education, None), ("month", bank.month, months),
                        ("last", bank.lastCampaignResult, ["failure", "other", "success", "unknown"]),
                        ("age", bank_age, ["18-25", "26-35", "36-45", "46-55", "56-60", "60+"])]:
    B[key + "s"], B[key] = codes(col, order)
B["yes"] = (bank.target == "yes").astype(int).tolist()
B["dur"] = bank.duration.astype(int).tolist()
B["bal"] = bank.accountBalance.astype(int).tolist()
B["calls"] = bank.numberOfContacts.astype(int).tolist()

os.makedirs(os.path.join(ROOT, "web"), exist_ok=True)
with open(os.path.join(ROOT, "web", "data.js"), "w", encoding="utf-8") as f:
    f.write("window.INS=" + json.dumps(I, separators=(",", ":")) + ";\n")
    f.write("window.BANK=" + json.dumps(B, separators=(",", ":")) + ";\n")
print("web/data.js written:", os.path.getsize(os.path.join(ROOT, "web", "data.js")) // 1000, "KB")
