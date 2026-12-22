# Business Intelligence Dashboards in Tableau: Insurance Claims & Bank Marketing

Two interactive Tableau dashboards that turn large tables of raw data into a few clear views a manager can act on:

1. **Insurance Claims & Fraud**: where the claim money goes and where fraud is concentrated (1,000 motor insurance claims).
2. **Bank Marketing Campaign**: whether a bank is calling the right customers at the right time (31,480 customers).

Each workbook has a main dashboard and an advanced dashboard, with KPI cards, calculated fields, filters and click actions that update every chart together.

**▶ Open the dashboards in your browser (no Tableau needed):** https://tushaalgadiya-hue.github.io/tableau-business-dashboards/
**▶ Video walkthrough:** [`video/dashboard_walkthrough.mp4`](video/dashboard_walkthrough.mp4) (8½ minutes, both dashboards explained)

![Insurance Claims & Fraud Analytics dashboard](images/1_insurance_claims_fraud_dashboard.png)

---

## Why I built this

I made these dashboards for the Business Intelligence course at Christ University, Bengaluru.
The aim was not to draw as many charts as possible, but to answer one business question per dashboard and make the answer easy to see.
In both cases the most useful finding was hidden behind the overall number:

- The overall fraud rate is 24.7%, but for **Major Damage** claims it is **60.5%**.
- The overall conversion rate is 11.75%, but the bank made the **most contacts in May**, the month with the **lowest success (6.7%)**.

### What I did, step by step
1. **Picked a business question** for each dataset, and the person who would use the answer.
2. **Cleaned the data**: removed an empty column, replaced "?" with "Unknown", checked for duplicates and odd values.
3. **Built calculated fields** in Tableau (fraud rate, fraud exposure, conversion rate, age, balance and call bands, month order).
4. **Designed the KPIs and charts**: each chart answers one smaller question, and the KPIs sit on the left so the big numbers are always visible.
5. **Added interactivity**: filter cards and dashboard actions, so one click on an age band, a day or a customer segment updates the whole dashboard.
6. **Wrote up the findings and recommendations** in the report.
7. **Rebuilt both workbooks as a web page** so anyone can use them from GitHub without installing Tableau (see *Web version* below).

---

## Dashboard 1: Insurance Claims & Fraud

**Question:** where is the money going, and which claims should the fraud team check first?
**Who it is for:** insurance managers, fraud analysts and underwriters.

### The data
1,000 motor insurance claims from 7 US states (NY, SC, WV, VA, NC, PA, OH), incidents from 1 January to 1 March 2015.
Each row is one claim, with details about the customer, the policy, the incident and the claim amount (split into injury, property and vehicle),
plus whether the claim was reported as fraud.

### KPIs

| KPI | Value |
|---|---:|
| Total claim amount | $52,761,940 |
| Number of claims | 1,000 |
| Average claim value | $52,762 |
| Fraud rate | 24.7% (247 claims) |
| Fraud exposure (claim amount of fraud claims) | $14,894,620 |

### Charts
**Main dashboard:** claim value by incident type and severity (stacked bar) · claims map with fraud rate on the labels ·
claim composition (donut) · fraud concentration by incident type and severity (heat map) · daily claim trend (line) · fraud rate by age band (bar).

**Advanced dashboard:** high-risk states by fraud loss (treemap) · claim amount by state (lollipop) · vehicle vs property claim by severity (butterfly) ·
injury claims by age band (pie) · claim profile by car make and age band (bubble chart).

**Interactivity:** clicking an age band or a day on the main dashboard filters the other charts (a dashboard filter action), and an incident type filter card narrows the view.

### Calculated fields

| Field | Formula (simplified) | Used for |
|---|---|---|
| Is Fraud | `IF [fraud_reported] = "Y" THEN 1 ELSE 0 END` | Counting fraud claims |
| Fraud Rate | `SUM([Is Fraud]) / COUNT([policy_number])` | Heat map, map labels, KPI |
| Fraud Exposure | `SUM(IF [fraud_reported] = "Y" THEN [total_claim_amount] END)` | KPI |
| Avg Claim Value | `AVG([total_claim_amount])` | KPI |
| Age Band | `IF [age] < 30 THEN "Under 30" ELSEIF [age] < 40 THEN "30-39" …` | Age charts |
| Claim vs Premium | `SUM([total_claim_amount]) / SUM([policy_annual_premium])` | Comparing payout with premium |
| Negative Property Claim | `-[property_claim]` | Left side of the butterfly chart |

### What the dashboard shows

| Finding | Number |
|---|---|
| Fraud is concentrated in **Major Damage** claims | 60.5% fraud rate, vs 6.7–12.9% for the other severity levels |
| **Total Loss** claims pay the most but are not the most fraudulent | 12.9% fraud rate |
| Single and multi-vehicle collisions are almost all of the money | $51.8M of $52.8M |
| The **vehicle** part is most of every claim | 71.9% vehicle, 14.0% property, 14.1% injury |
| The states with the most money are not the states with the most fraud | NY has the highest claim amount ($14.8M, 22.1% fraud); OH has the least money but the highest fraud rate (43.5%) |

### Recommendations
- Give every Major Damage claim a second review before payment.
- Review how the severity level is decided, because fraud seems to be linked to it.
- Focus cost control on vehicle repairs and parts, the biggest share of the payout.
- Treat age, hobby and occupation patterns as hints for investigation, not rules, because some groups are small.
- Collect a longer period of data so seasonal patterns can be seen.

---

## Dashboard 2: Bank Marketing Campaign

**Question:** is the bank calling the right customers at the right time, so the same number of calls brings more deposits?
**Who it is for:** the call-centre manager, the campaign manager and the product team.

### The data
A bank called customers to offer a term deposit. **Each row is one customer** who was contacted (31,480 customers, 87,504 calls in total),
with their age, job, marital status, education, account balance and loans, details of the last call, how many times they were called in this campaign,
the result of any earlier campaign, and whether they subscribed.

### KPIs

| KPI | Value |
|---|---:|
| Total contacts (customers contacted) | 31,480 |
| Subscriptions | 3,700 |
| Conversion rate | 11.75% |
| Average calls per customer | 2.78 |
| Average call duration | 4.3 minutes |

### Charts
**Main dashboard:** effort vs outcome by month (customers as bars, conversion rate as a line) · conversion rate by job ·
call duration vs account balance (scatter, coloured by result) · result of the previous campaign (donut) · customers by age group and marital status.

**Advanced dashboard:** subscriptions and conversion by occupation (treemap) · monthly conversion rate (line) ·
average balance by job and marital status (highlight table) · customer mix by occupation (pie) · customers by age group and marital status.

**Interactivity:** hovering over an age group and marital status filters the other charts (a hover filter action), filter cards let you pick the result (yes / no),
and clicking the previous-campaign donut opens the dataset's page (a URL action).

### Calculated fields

| Field | Formula (simplified) | Used for |
|---|---|---|
| Subscribed | `IF [target] = "yes" THEN 1 ELSE 0 END` | Counting deposits |
| Conversion Rate | `SUM([Subscribed]) / COUNT([Subscribed])` | Most charts |
| Month Sort / Month Name | `CASE [month] WHEN "jan" THEN 1 …` | Showing January to December in order |
| Age Band, Balance Band, Call Length Band, Contact Effort Band | `IF … ELSEIF …` groupings | Segment charts |
| Previously Contacted | `IF ISNULL([daySinceLastCampaign]) THEN "Never contacted before" ELSE "Contacted in a prior campaign" END` | Separating new and returning customers |
| Avg Calls per Client | `AVG([numberOfContacts])` | KPI |
| Avg Call Duration (min) | `AVG([duration]) / 60` | KPI |

### What the dashboard shows

| Finding | Number |
|---|---|
| The busiest month is the worst month | May: 9,514 customers (30% of all), 6.7% conversion |
| The quiet months work best | March 52.9%, September 46.3%, October 43.5%, December 43.3%, together only 1,423 customers |
| Past customers are the best customers | 64.0% conversion if the previous campaign was a success, vs 9.2% for new customers |
| Calling the same person again and again does not help | 14.8% after 1 call, 6.1% after 6–10 calls, 4.3% after 11+ |
| Students and retirees say yes most often, but few were called | Students 27.8% (645 customers), retired 22.8% (1,616); workers 7.4% (6,781) |
| Higher balance, higher conversion | 6.9% for balance 0 or less, 16.7% for balance over 2,000 |

### Recommendations
- Make fewer calls in May and more in March, September, October and December.
- Call customers who said yes in an earlier campaign first.
- Limit how many times the same customer is called.
- Prefer customers with higher balances and fewer loans.
- Make a special offer for students and retirees.

---

## Web version (no Tableau needed)

[`index.html`](index.html) is a chart-for-chart copy of the four Tableau dashboards that runs in any browser. It is published with GitHub Pages at
**https://tushaalgadiya-hue.github.io/tableau-business-dashboards/**

- **Same layout and charts:** KPI cards on the left, the same chart types (stacked bars, filled map, donut, highlight tables, treemaps,
  lollipop, butterfly, packed bubbles, dual-axis bar and line), the same colours and the same titles.
- **Same numbers:** every chart is calculated live from the full CSV data with the same formulas as the Tableau calculated fields
  (for example *Fraud Rate = fraud claims ÷ claims*, *Conversion Rate = subscriptions ÷ customers*). The KPIs match the workbooks exactly.
- **Same interactivity:** the incident type and target filter cards, and the dashboard actions: click an age band or a day (insurance),
  or a bar segment for an age group and marital status (bank), to filter the other charts. Hover over any mark for a tooltip.
  In Tableau the bank segment action ran on hover; on the web it runs on click so the page does not jump while you move the mouse.
- **How it is built:** [`analysis/build_web_data.py`](analysis/build_web_data.py) packs both CSV files into `web/data.js`;
  [`web/app.js`](web/app.js) draws the charts with [Apache ECharts](https://echarts.apache.org/) (bubble packing with d3-hierarchy,
  state shapes from us-atlas). All libraries are stored in the `web/` folder, so the page does not depend on any other website.

| Web version: insurance | Web version: bank marketing |
|---|---|
| ![](images/5_web_version_insurance.png) | ![](images/6_web_version_bank.png) |

## Check the numbers yourself

[`analysis/check_numbers.py`](analysis/check_numbers.py) recalculates every KPI and finding above directly from the CSV files with pandas,
so the dashboard numbers can be checked without Tableau:

```
pip install pandas
python analysis/check_numbers.py
```

## How to open the dashboards

**In a browser:** open the link above, or download the repository and double-click `index.html`.

**In Tableau:**
1. Install **Tableau Public** (free) from https://public.tableau.com, or Tableau Desktop / Tableau Reader.
2. Open a file from the `dashboards/` folder. The data is packaged inside each `.twbx`, so nothing else is needed.
3. Use the tabs at the bottom to switch between the main and the advanced dashboard.

## Data notes

- **Insurance:** the original file has an empty last column (`_c39`) and a "?" for missing values in three columns
  (collision type, property damage, police report). `data/insurance_claims_clean.csv` drops the empty column and replaces "?" with "Unknown".
  None of the dashboard charts use those three columns, so they do not change any number. One row has a negative umbrella limit (-1,000,000),
  which looks like an error in the source; umbrella limit is not used in any chart.
- **Bank marketing:** `daySinceLastCampaign` is blank for the 25,742 customers who were never contacted before. The "Previously Contacted" field uses this.
  The contact type "unknown" (9,079 customers) was kept because this group behaves differently (4.2% conversion).

## Limitations
- The insurance data covers only two months and 1,000 claims, so it cannot show seasons, and some small groups are not reliable.
- "Fraud reported" means the claim was flagged, not that fraud was proven.
- The bank data has a month but no year, so it cannot show year-on-year trends. The best months also had the fewest calls,
  so the month alone may not explain the higher success.
- Call duration is only known after the call, so it cannot be used to decide whom to call.

## Folder structure

```
├── dashboards/
│   ├── Insurance_Claims_Fraud_Dashboard.twbx    Tableau workbook (data packaged inside)
│   └── Bank_Marketing_Campaign_Dashboard.twbx   Tableau workbook (data packaged inside)
├── data/
│   ├── insurance_claims_clean.csv
│   └── bank_marketing_campaign.csv
├── images/                                       screenshots of all four dashboards
├── index.html                                    web version of all four dashboards
├── web/                                          chart code (app.js), packed data (data.js) and libraries
├── video/dashboard_walkthrough.mp4               8½-minute walkthrough
├── analysis/
│   ├── check_numbers.py                          recalculates every KPI with pandas
│   └── build_web_data.py                         builds web/data.js from the CSV files
└── report/Dashboards_Project_Report.pdf          full project report
```

## More screenshots

**Advanced Insurance Loss & Fraud Monitoring**
![Advanced insurance dashboard](images/2_insurance_advanced_fraud_monitoring.png)

**Bank Marketing Campaign Analytics**
![Bank marketing dashboard](images/3_bank_marketing_dashboard.png)

**Advanced Bank Marketing Campaign Analytics**
![Advanced bank marketing dashboard](images/4_bank_marketing_advanced_dashboard.png)

## Data sources
- **Insurance claims:** the auto insurance claims dataset (1,000 claims, 40 columns), available on Kaggle
  ([buntyshah, Insurance Fraud Claims Detection](https://www.kaggle.com/code/buntyshah/insurance-fraud-claims-detection/input?select=insurance_claims.csv))
  and Mendeley Data ([doi:10.17632/992mh7dk9y.2](https://doi.org/10.17632/992mh7dk9y.2)).
- **Bank marketing:** a version of the UCI Bank Marketing dataset with renamed columns
  ([UCI Machine Learning Repository](https://archive.ics.uci.edu/dataset/222/bank+marketing); Moro, Cortez & Rita, 2014).

## Libraries used by the web version
[Apache ECharts](https://echarts.apache.org/) (Apache License 2.0) · [d3-hierarchy](https://github.com/d3/d3-hierarchy) (ISC) ·
[us-atlas](https://github.com/topojson/us-atlas) (ISC, based on US Census Bureau shapes)

## Author
**Tushaal Gadiya**, B.Sc. Data Science, Christ University, Bengaluru.
Business Intelligence course project.
