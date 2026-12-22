/* Web replica of the two Tableau workbooks.
   Every chart is recalculated from the full data (web/data.js) whenever a filter changes. */
(function () {
  "use strict";
  const I = window.INS, B = window.BANK;
  echarts.registerMap("useast", window.US_EAST);

  // ------------------------------------------------------------------ colours (Tableau 10 + the gradients used in the workbooks)
  const T10 = { blue: "#4e79a7", orange: "#f28e2b", red: "#e15759", teal: "#76b7b2", green: "#59a14f",
                yellow: "#edc948", purple: "#b07aa1", pink: "#ff9da7", brown: "#9c755f", gray: "#bab0ac" };
  const SEV_COLOR = { "Major Damage": T10.blue, "Minor Damage": T10.orange, "Total Loss": T10.red, "Trivial Damage": T10.teal };
  const AGE_COLOR = { "30-39": T10.blue, "40-49": T10.orange, "50-59": T10.red, "60+": T10.teal, "Under 30": T10.green };
  const MARITAL_COLOR = { divorced: T10.blue, married: T10.orange, single: T10.red };
  const LAST_COLOR = { failure: T10.red, other: T10.blue, success: T10.green, unknown: T10.yellow };
  const T20 = ["#4e79a7", "#a0cbe8", "#f28e2b", "#ffbe7d", "#59a14f", "#8cd17d", "#b6992d", "#f1ce63", "#499894", "#86bcb6",
               "#e15759", "#ff9d9a", "#79706e", "#bab0ac", "#d37295", "#fabfd2", "#b07aa1", "#d4a6c8", "#9d7660", "#d7b5a6"];
  const GRAD = {
    teal:   ["#d1ece8", "#8ccbc6", "#4fa3ad", "#2b6f86"],
    purple: ["#f2d8ec", "#dcaad3", "#b77bb5", "#7c4b8f"],
    orange: ["#f8d36a", "#f3a43c", "#e06a24", "#b4421b", "#8a2a12"],
    green:  ["#dcdc6a", "#a9cc5c", "#6fb055", "#358a43", "#17602e"],
    blue:   ["#b9d7ec", "#87b5d8", "#4f88ba", "#2a5783"],
    balance:["#fde2b8", "#f8ae63", "#e2712d", "#b6431b", "#8a2a12"]
  };

  // ------------------------------------------------------------------ helpers
  const fmtInt = v => Math.round(v).toLocaleString("en-US");
  const fmtUSD = v => "$" + fmtInt(v);
  const fmtPct = (v, d = 2) => (100 * v).toFixed(d) + "%";
  function short(v) { // Tableau-style axis numbers: 5M, 500K
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toFixed(a % 1e6 === 0 ? 0 : 1).replace(/\.0$/, "") + "M";
    if (a >= 1e3) return (v / 1e3).toFixed(0) + "K";
    return String(v);
  }
  function kpiMoney(v) { return v >= 1e6 ? "$" + Math.round(v / 1e6) + "M" : fmtUSD(v); }
  function lerpColor(stops, t) {
    t = Math.max(0, Math.min(1, isFinite(t) ? t : 0));
    const p = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)), f = p - i;
    const a = hex(stops[i]), b = hex(stops[i + 1]);
    return "rgb(" + a.map((x, k) => Math.round(x + (b[k] - x) * f)).join(",") + ")";
  }
  function hex(h) { h = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
  const AXIS = { axisLine: { lineStyle: { color: "#c9c9c9" } }, axisTick: { show: false },
                 axisLabel: { color: "#777", fontSize: 11 }, splitLine: { lineStyle: { color: "#eee" } },
                 nameTextStyle: { color: "#555", fontSize: 12 } };
  const ax = extra => Object.assign({}, JSON.parse(JSON.stringify(AXIS)), extra);
  const TIP = { backgroundColor: "#fff", borderColor: "#ccc", textStyle: { color: "#333", fontSize: 12 }, confine: true };

  const charts = {};
  function chart(id) {
    const el = document.getElementById(id);
    if (!charts[id]) charts[id] = echarts.init(el, null, { renderer: "canvas" });
    return charts[id];
  }
  function draw(id, option) { chart(id).setOption(Object.assign({ animationDuration: 300, textStyle: { fontFamily: "Segoe UI, system-ui, sans-serif" } }, option), true); }
  function onClick(id, fn) { const c = chart(id); c.off("click"); c.on("click", fn); }

  // ------------------------------------------------------------------ INSURANCE: filters and aggregation
  const IS = { types: new Set(I.types.map((_, i) => i)), age: null, day: null };
  const dayLabel = d => new Date(Date.UTC(2015, 0, 1 + d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  function insRows(skip) {
    const out = [];
    for (let r = 0; r < I.n; r++) {
      if (!IS.types.has(I.type[r])) continue;
      if (skip !== "age" && IS.age !== null && I.age[r] !== IS.age) continue;
      if (skip !== "day" && IS.day !== null && I.day[r] !== IS.day) continue;
      out.push(r);
    }
    return out;
  }
  const sum = (rows, col) => rows.reduce((a, r) => a + col[r], 0);
  function groupBy(rows, keyFn, init, add) {
    const m = new Map();
    for (const r of rows) { const k = keyFn(r); if (!m.has(k)) m.set(k, init()); add(m.get(k), r); }
    return m;
  }
  const claimAgg = () => ({ n: 0, fraud: 0, total: 0, injury: 0, property: 0, vehicle: 0 });
  function addClaim(a, r) { a.n++; a.fraud += I.fraud[r]; a.total += I.total[r]; a.injury += I.injury[r]; a.property += I.property[r]; a.vehicle += I.vehicle[r]; }

  function insKPIs(rows) {
    const total = sum(rows, I.total), n = rows.length, fraud = sum(rows, I.fraud);
    const exposure = rows.reduce((a, r) => a + (I.fraud[r] ? I.total[r] : 0), 0);
    return [[kpiMoney(total), "Total Claim Amount", fmtUSD(total)], [fmtInt(n), "Claim Count"],
            [n ? fmtUSD(total / n) : "–", "Average Claim Amount"], [n ? (100 * fraud / n).toFixed(1) + "%" : "–", "Fraud Rate"],
            [kpiMoney(exposure), "Fraud Exposure", fmtUSD(exposure)]];
  }

  // ------------------------------------------------------------------ INSURANCE MAIN
  function renderInsMain() {
    const rows = insRows();
    // Claim Value by Type: stacked bar, incident type x severity
    const sevOrder = ["Trivial Damage", "Total Loss", "Minor Damage", "Major Damage"];
    const byTS = groupBy(rows, r => I.type[r] + "|" + I.sev[r], () => ({ v: 0 }), (a, r) => { a.v += I.total[r]; });
    const typeMax = Math.max(1, ...I.types.map((_, t) => sevOrder.reduce((s, sv) => s + ((byTS.get(t + "|" + I.sevs.indexOf(sv)) || {}).v || 0), 0)));
    draw("c-type", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `${p.name}<br>${p.seriesName}: <b>${fmtUSD(p.value)}</b>` }, TIP),
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: "#555" }, data: ["Major Damage", "Minor Damage", "Total Loss", "Trivial Damage"] },
      grid: { left: 120, right: 20, top: 30, bottom: 40 },
      yAxis: ax({ type: "category", data: I.types.map(t => t.replace(" Collision", "\nCollision")), inverse: true, name: "Incident Type", nameLocation: "start", nameGap: 8, splitLine: { show: false } }),
      xAxis: ax({ type: "value", name: "Total Claim Amount", nameLocation: "middle", nameGap: 26, axisLabel: { color: "#777", formatter: short } }),
      series: sevOrder.map(sv => ({
        name: sv, type: "bar", stack: "s", barWidth: "62%", itemStyle: { color: SEV_COLOR[sv] },
        label: { show: true, color: "#fff", fontSize: 11, formatter: p => p.value > typeMax * 0.12 ? fmtInt(p.value) : "" },
        data: I.types.map((_, t) => (byTS.get(t + "|" + I.sevs.indexOf(sv)) || {}).v || 0)
      }))
    });

    // Claims Map: filled states, colour = total claim, label = fraud rate
    const NAMES = { NY: "New York", SC: "South Carolina", WV: "West Virginia", VA: "Virginia", NC: "North Carolina", PA: "Pennsylvania", OH: "Ohio" };
    const bySt = groupBy(rows, r => I.state[r], claimAgg, addClaim);
    const stData = [...bySt].map(([s, a]) => ({ name: NAMES[I.states[s]], value: a.total, rate: a.fraud / a.n, n: a.n, code: I.states[s] }));
    const vmax = Math.max(1, ...stData.map(d => d.value)), vmin = Math.min(vmax, ...stData.map(d => d.value));
    draw("c-map", {
      tooltip: Object.assign({ trigger: "item", formatter: p => p.data && p.data.rate !== undefined ? `<b>${p.name}</b><br>Total claim: ${fmtUSD(p.data.value)}<br>Fraud rate: ${fmtPct(p.data.rate)}<br>Claims: ${p.data.n}` : p.name }, TIP),
      visualMap: { show: true, min: vmin, max: vmax, orient: "horizontal", left: "center", bottom: 0, itemWidth: 10, itemHeight: 110, calculable: false,
                   text: [short(vmax), short(vmin)], textStyle: { fontSize: 10, color: "#666" }, inRange: { color: GRAD.teal } },
      series: [{ type: "map", map: "useast", roam: false, aspectScale: 0.8, top: 0, bottom: 30, left: 0, right: 0, selectedMode: false,
                 itemStyle: { areaColor: "#ececec", borderColor: "#fff", borderWidth: 1 },
                 emphasis: { label: { show: true }, itemStyle: { borderColor: "#333" } },
                 label: { show: true, fontSize: 11, color: "#123", formatter: p => p.data && p.data.rate !== undefined ? fmtPct(p.data.rate) : "" },
                 data: stData }]
    });

    // Claim Composition: donut of injury / property / vehicle
    const parts = [["Injury Claim", sum(rows, I.injury), T10.red], ["Property Claim", sum(rows, I.property), T10.blue], ["Vehicle Claim", sum(rows, I.vehicle), T10.green]];
    draw("c-comp", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `${p.name}: <b>${fmtUSD(p.value)}</b> (${p.percent}%)` }, TIP),
      legend: { top: 0, right: 0, orient: "vertical", itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: "#555" } },
      series: [{ type: "pie", radius: ["28%", "58%"], center: ["45%", "58%"], startAngle: 90, label: { formatter: p => fmtInt(p.value), fontSize: 11, color: "#333" },
                 labelLine: { length: 6, length2: 6 }, data: parts.map(([n, v, c]) => ({ name: n, value: v, itemStyle: { color: c } })) }]
    });

    // Fraud by Age: bars sorted by fraud rate, with an average line. Clicking a bar filters the dashboard.
    const ageRows = insRows("age");
    const byAge = groupBy(ageRows, r => I.age[r], claimAgg, addClaim);
    const ages = [...byAge].map(([a, x]) => ({ a, rate: x.fraud / x.n, n: x.n })).sort((p, q) => q.rate - p.rate);
    const avgRate = ages.reduce((s, x) => s + x.rate, 0) / Math.max(1, ages.length);
    draw("c-age", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `Age band: <b>${p.name}</b><br>Fraud rate: ${fmtPct(p.value)}<br>Claims: ${ages[p.dataIndex].n}<br><i>Click to filter</i>` }, TIP),
      grid: { left: 74, right: 16, top: 14, bottom: 44 },
      xAxis: ax({ type: "category", data: ages.map(x => I.ages[x.a]), name: "Age Band", nameLocation: "middle", nameGap: 26 }),
      yAxis: ax({ type: "value", name: "Fraud Rate", nameLocation: "middle", nameGap: 58, axisLabel: { color: "#777", formatter: v => (100 * v).toFixed(0) + ".00%" } }),
      series: [{ type: "bar", barWidth: "76%", data: ages.map(x => ({ value: x.rate, itemStyle: { color: T10.yellow, opacity: IS.age === null || IS.age === x.a ? 1 : 0.35 } })),
                 markLine: { symbol: "none", silent: true, lineStyle: { color: "#777", type: "solid" }, label: { formatter: "Average", position: "insideStartTop", color: "#666" }, data: [{ yAxis: avgRate }] } }]
    });
    onClick("c-age", p => { const a = ages[p.dataIndex].a; IS.age = IS.age === a ? null : a; renderIns(); });

    // Fraud Concentration: highlight table, severity x incident type, colour + label = fraud rate
    const byCell = groupBy(rows, r => I.sev[r] + "|" + I.type[r], claimAgg, addClaim);
    const cells = [...byCell].map(([k, a]) => { const [s, t] = k.split("|").map(Number); return { value: [t, s, a.fraud / a.n], n: a.n }; });
    const rates = cells.map(c => c.value[2]);
    draw("c-conc", {
      tooltip: Object.assign({ formatter: p => `${I.sevs[p.data.value[1]]} · ${I.types[p.data.value[0]]}<br>Fraud rate: <b>${fmtPct(p.data.value[2])}</b><br>Claims: ${p.data.n}` }, TIP),
      grid: { left: 110, right: 10, top: 46, bottom: 4 },
      xAxis: ax({ type: "category", position: "top", data: I.types.map(t => t.replace(" Collision", "").replace("Multi-vehicle", "Multi-veh..").replace("Single Vehicle", "Single Ve..").replace("Vehicle Theft", "Vehicle T..")), splitLine: { show: false }, axisLine: { show: false } }),
      yAxis: ax({ type: "category", data: I.sevs, inverse: true, splitLine: { show: false }, axisLine: { show: false } }),
      visualMap: { min: Math.min(...rates), max: Math.max(...rates, 0.0001), dimension: 2, orient: "horizontal", right: 0, top: 0, itemWidth: 10, itemHeight: 110,
                   text: [fmtPct(Math.max(...rates)), fmtPct(Math.min(...rates))], textStyle: { fontSize: 10, color: "#666" }, inRange: { color: GRAD.purple }, calculable: false },
      series: [{ type: "heatmap", data: cells, itemStyle: { borderColor: "#fff", borderWidth: 1 },
                 label: { show: true, fontSize: 12, color: "#222", formatter: p => fmtPct(p.data.value[2]) } }]
    });

    // Daily Claim Trend: one point per day, average line. Clicking a point filters the dashboard.
    const dayRows = insRows("day");
    const byDay = groupBy(dayRows, r => I.day[r], () => ({ v: 0 }), (a, r) => { a.v += I.total[r]; });
    const days = [...byDay].sort((a, b) => a[0] - b[0]);
    const dayAvg = days.reduce((s, d) => s + d[1].v, 0) / Math.max(1, days.length);
    draw("c-trend", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `${dayLabel(p.data[0])}, 2015<br>Total claim: <b>${fmtUSD(p.data[1])}</b><br><i>Click to filter</i>` }, TIP),
      grid: { left: 58, right: 16, top: 8, bottom: 38 },
      xAxis: ax({ type: "value", min: -4, max: 60, interval: 10, name: "Day of Incident Date [2015]", nameLocation: "middle", nameGap: 24,
                  axisLabel: { color: "#777", formatter: v => dayLabel(v) }, splitLine: { show: false } }),
      yAxis: ax({ type: "value", name: "Total Claim", nameLocation: "middle", nameGap: 42, axisLine: { show: false, onZero: false }, axisLabel: { color: "#777", formatter: short } }),
      series: [{ type: "line", data: days.map(d => [d[0], d[1].v]), symbol: "circle", symbolSize: d => IS.day === d[0] ? 9 : 4, showAllSymbol: true,
                 lineStyle: { color: T10.blue, width: 2 }, itemStyle: { color: T10.blue },
                 markLine: { symbol: "none", silent: true, lineStyle: { color: "#777", type: "solid" }, label: { formatter: "Average", position: "insideStartTop", color: "#666" }, data: [{ yAxis: dayAvg }] } }]
    });
    onClick("c-trend", p => { const d = p.data[0]; IS.day = IS.day === d ? null : d; renderIns(); });
  }

  // ------------------------------------------------------------------ INSURANCE ADVANCED
  function renderInsAdv() {
    const rows = insRows();
    // High-Risk States by Fraud Loss: treemap severity -> state, size = claim amount, colour = fraud rate
    const leaves = groupBy(rows, r => I.sev[r] + "|" + I.state[r], claimAgg, addClaim);
    const sevGroups = new Map();
    let maxRate = 0;
    for (const [k, a] of leaves) {
      const [s, st] = k.split("|").map(Number); const rate = a.fraud / a.n; maxRate = Math.max(maxRate, rate);
      if (!sevGroups.has(s)) sevGroups.set(s, []);
      sevGroups.get(s).push({ name: I.states[st], value: a.total, rate, n: a.n, sev: I.sevs[s] });
    }
    const treeTotal = sum(rows, I.total);
    const treeData = [...sevGroups].map(([s, ch]) => ({ name: I.sevs[s], children: ch.map(c => Object.assign(c, { itemStyle: { color: lerpColor(GRAD.orange, c.rate / (maxRate || 1)) } })) }));
    draw("c-tree", {
      tooltip: Object.assign({ formatter: p => p.data.rate === undefined ? `<b>${p.name}</b><br>Claim amount: ${fmtUSD(p.value)}` :
        `<b>${p.data.name}</b> · ${p.data.sev}<br>Claim amount: ${fmtUSD(p.value)}<br>Fraud rate: ${fmtPct(p.data.rate)}<br>Claims: ${p.data.n}` }, TIP),
      series: [{ type: "treemap", roam: false, nodeClick: false, breadcrumb: { show: false }, width: "100%", height: "100%", top: 6, left: 0, sort: "desc",
                 levels: [{ itemStyle: { borderColor: "#fff", borderWidth: 3, gapWidth: 3 } }, { itemStyle: { borderColor: "#fff", borderWidth: 0, gapWidth: 1 } }],
                 label: { show: true, position: "insideTopLeft", fontSize: 12, color: "#fff", formatter: p => p.data.rate === undefined || p.value < treeTotal * 0.02 ? "" : `${p.name}\n${fmtPct(p.data.rate)}` },
                 upperLabel: { show: false }, data: treeData }]
    });

    // Claim Amount by State: lollipop
    const bySt = groupBy(rows, r => I.state[r], claimAgg, addClaim);
    const states = I.states.map((s, i) => ({ s, v: (bySt.get(i) || { total: 0 }).total }));
    draw("c-lolli", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `${p.name}: <b>${fmtUSD(p.value)}</b>` }, TIP),
      grid: { left: 70, right: 20, top: 18, bottom: 40 },
      yAxis: ax({ type: "category", data: states.map(x => x.s), inverse: true, name: "Incident ..", nameLocation: "start", nameGap: 6, splitLine: { show: false } }),
      xAxis: ax({ type: "value", name: "Total Claim Amount", nameLocation: "middle", nameGap: 26, axisLabel: { color: "#777", formatter: short } }),
      series: [{ type: "bar", barWidth: 2, itemStyle: { color: "#1f2c8f" }, data: states.map(x => x.v), silent: true, tooltip: { show: false } },
               { type: "scatter", symbolSize: 11, itemStyle: { color: "#1a1aff" }, data: states.map(x => x.v), z: 3 }]
    });

    // Vehicle Claim vs Property Claim: butterfly with two panes
    const bySev = groupBy(rows, r => I.sev[r], claimAgg, addClaim);
    const sev = I.sevs.map((s, i) => ({ s, veh: (bySev.get(i) || {}).vehicle || 0, prop: (bySev.get(i) || {}).property || 0 }));
    draw("c-fly", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `${p.name}<br>${p.seriesName}: <b>${fmtUSD(Math.abs(p.value))}</b>` }, TIP),
      grid: [{ left: 110, right: "52%", top: 10, bottom: 46 }, { left: "55%", right: 18, top: 10, bottom: 46 }],
      yAxis: [ax({ type: "category", gridIndex: 0, data: sev.map(x => x.s), inverse: true, splitLine: { show: false } }),
              ax({ type: "category", gridIndex: 1, data: sev.map(x => x.s), inverse: true, axisLabel: { show: false }, splitLine: { show: false } })],
      xAxis: [ax({ type: "value", gridIndex: 0, splitNumber: 3, name: "Vehicle Claim", nameLocation: "middle", nameGap: 26, axisLabel: { color: "#777", formatter: short, showMaxLabel: false } }),
              ax({ type: "value", gridIndex: 1, max: 0, splitNumber: 3, name: "Negative Property Claim", nameLocation: "middle", nameGap: 26, axisLabel: { color: "#777", formatter: short } })],
      series: [{ name: "Vehicle Claim", type: "bar", xAxisIndex: 0, yAxisIndex: 0, barWidth: "70%", itemStyle: { color: "#79a3cc" }, data: sev.map(x => x.veh) },
               { name: "Property Claim", type: "bar", xAxisIndex: 1, yAxisIndex: 1, barWidth: "70%", itemStyle: { color: "#f5a85c" }, data: sev.map(x => -x.prop) }]
    });

    // Age-wise injury claim: pie by age band
    const byAge = groupBy(rows, r => I.age[r], claimAgg, addClaim);
    draw("c-injpie", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `${p.name}: <b>${fmtUSD(p.value)}</b> (${p.percent}%)` }, TIP),
      series: [{ type: "pie", radius: "62%", center: ["50%", "55%"], startAngle: 90,
                 label: { formatter: p => `${fmtInt(p.value)}\n${p.name}`, fontSize: 11, color: "#333" }, labelLine: { length: 6, length2: 4 },
                 data: [...byAge].sort((a, b) => I.ages[a[0]].localeCompare(I.ages[b[0]])).map(([a, x]) => ({ name: I.ages[a], value: x.injury, itemStyle: { color: AGE_COLOR[I.ages[a]] } })) }]
    });

    // Customer vehicle claim Profile: packed bubbles per car make x age band
    const byMA = groupBy(rows, r => I.make[r] + "|" + I.age[r], claimAgg, addClaim);
    const nodes = [...byMA].map(([k, a]) => { const [m, g] = k.split("|").map(Number); return { make: I.makes[m], age: I.ages[g], total: a.total, vehicle: a.vehicle, n: a.n }; });
    drawBubbles(nodes);
  }

  function drawBubbles(nodes) {
    const c = chart("c-bubble"), w = c.getWidth(), h = c.getHeight();
    if (!nodes.length) { draw("c-bubble", {}); return; }
    const root = d3.hierarchy({ children: nodes }).sum(d => d.total || 0);
    d3.pack().size([w, h]).padding(1.5)(root);
    const vmax = Math.max(...nodes.map(n => n.vehicle)), vmin = Math.min(...nodes.map(n => n.vehicle));
    const leaves = root.leaves();
    draw("c-bubble", {
      tooltip: Object.assign({ trigger: "item", formatter: p => { const d = leaves[p.dataIndex].data;
        return `<b>${d.make}</b> · age ${d.age}<br>Total claim: ${fmtUSD(d.total)}<br>Vehicle claim: ${fmtUSD(d.vehicle)}<br>Claims: ${d.n}`; } }, TIP),
      grid: { left: 0, right: 0, top: 0, bottom: 0 },
      xAxis: { type: "value", min: 0, max: w, show: false }, yAxis: { type: "value", min: 0, max: h, show: false, inverse: true },
      series: [{ type: "scatter", data: leaves.map(l => [l.x, l.y, l.r]), symbolSize: d => 2 * d[2],
                 itemStyle: { color: p => lerpColor(GRAD.green, (leaves[p.dataIndex].data.vehicle - vmin) / ((vmax - vmin) || 1)), opacity: 0.95 },
                 label: { show: true, position: "inside", color: "#fff", fontSize: 11, formatter: p => leaves[p.dataIndex].r > 17 ? leaves[p.dataIndex].data.make : "" } }]
    });
  }

  // ------------------------------------------------------------------ BANK: filters and aggregation
  const BS = { targets: new Set([0, 1]), age: null, marital: null };
  const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function bankRows(skip) {
    const out = [];
    for (let r = 0; r < B.n; r++) {
      if (!BS.targets.has(B.yes[r])) continue;
      if (skip !== "seg" && BS.age !== null && (B.age[r] !== BS.age || B.marital[r] !== BS.marital)) continue;
      out.push(r);
    }
    return out;
  }
  const custAgg = () => ({ n: 0, yes: 0, bal: 0, dur: 0, calls: 0 });
  function addCust(a, r) { a.n++; a.yes += B.yes[r]; a.bal += B.bal[r]; a.dur += B.dur[r]; a.calls += B.calls[r]; }

  function bankKPIs(rows) {
    const a = custAgg(); rows.forEach(r => addCust(a, r));
    return [[fmtInt(a.n), "Total Contacts"], [fmtInt(a.yes), "Total Subscriptions"], [a.n ? fmtPct(a.yes / a.n) : "–", "Conversion Rate"],
            [a.n ? (a.calls / a.n).toFixed(2) : "–", "Average Calls per Client"], [a.n ? (a.dur / a.n / 60).toFixed(1) : "–", "Average Call Duration (min)"]];
  }

  function drawAgeMarital(id) {
    const rows = bankRows("seg");
    const by = groupBy(rows, r => B.age[r] + "|" + B.marital[r], () => ({ n: 0 }), (a) => { a.n++; });
    const order = ["single", "married", "divorced"];
    draw(id, {
      tooltip: Object.assign({ trigger: "item", formatter: p => `Age ${p.name} · ${p.seriesName}<br>Customers: <b>${fmtInt(p.value)}</b><br><i>Click to filter</i>` }, TIP),
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: "#555" }, data: ["divorced", "married", "single"] },
      grid: { left: 52, right: 10, top: 34, bottom: 44 },
      xAxis: ax({ type: "category", data: B.ages, name: "Age Band", nameLocation: "middle", nameGap: 26, splitLine: { show: false } }),
      yAxis: ax({ type: "value", name: "Count of Id", nameLocation: "middle", nameGap: 38, axisLabel: { color: "#777", formatter: short } }),
      series: order.map(m => { const mi = B.maritals.indexOf(m); return {
        name: m, type: "bar", stack: "s", barWidth: "62%",
        itemStyle: { color: MARITAL_COLOR[m] },
        data: B.ages.map((_, a) => ({ value: (by.get(a + "|" + mi) || { n: 0 }).n,
                                     itemStyle: { opacity: BS.age === null || (BS.age === a && BS.marital === mi) ? 1 : 0.35 } })) }; })
    });
    onClick(id, p => { const a = p.dataIndex, m = B.maritals.indexOf(p.seriesName);
      if (BS.age === a && BS.marital === m) { BS.age = null; BS.marital = null; } else { BS.age = a; BS.marital = m; } renderBank(); });
  }

  // ------------------------------------------------------------------ BANK MAIN
  function renderBankMain() {
    const rows = bankRows();
    // Conversion Rate by Job
    const byJob = groupBy(rows, r => B.job[r], custAgg, addCust);
    const jobs = [...byJob].map(([j, a]) => ({ j, rate: a.yes / a.n, n: a.n, yes: a.yes })).sort((p, q) => q.rate - p.rate);
    const rmin = Math.min(...jobs.map(x => x.rate)), rmax = Math.max(...jobs.map(x => x.rate));
    const avg = jobs.reduce((s, x) => s + x.rate, 0) / Math.max(1, jobs.length);
    draw("c-job", {
      tooltip: Object.assign({ trigger: "item", formatter: p => { const x = jobs[p.dataIndex]; return `<b>${B.jobs[x.j]}</b><br>Conversion rate: ${fmtPct(x.rate)}<br>Subscriptions: ${fmtInt(x.yes)} of ${fmtInt(x.n)}`; } }, TIP),
      grid: { left: 110, right: 60, top: 26, bottom: 40 },
      yAxis: ax({ type: "category", data: jobs.map(x => B.jobs[x.j]), inverse: true, name: "Job", nameLocation: "start", nameGap: 6, splitLine: { show: false } }),
      xAxis: ax({ type: "value", name: "Conversion Rate", nameLocation: "middle", nameGap: 26, axisLabel: { color: "#777", formatter: v => (100 * v).toFixed(2) + "%" } }),
      series: [{ type: "bar", barWidth: "78%", data: jobs.map(x => ({ value: x.rate, itemStyle: { color: lerpColor(GRAD.blue, (x.rate - rmin) / ((rmax - rmin) || 1)) } })),
                 label: { show: true, position: "right", fontSize: 11, color: "#333", formatter: p => fmtPct(p.value) },
                 markLine: { symbol: "none", silent: true, lineStyle: { color: "#777", type: "solid" }, label: { formatter: "Average", position: "insideEndTop", color: "#666" }, data: [{ xAxis: avg }] } }]
    });

    // Effort vs Outcome by Month: bars = customers contacted, line = conversion rate (two axes, as in the workbook)
    const byM = groupBy(rows, r => B.month[r], custAgg, addCust);
    const months = B.months.map((_, i) => byM.get(i) || custAgg());
    draw("c-month", {
      tooltip: Object.assign({ trigger: "axis", axisPointer: { type: "shadow" },
        formatter: ps => `<b>${ps[0].name}</b><br>Customers contacted: ${fmtInt(ps[0].value)}<br>Conversion rate: ${fmtPct(ps[1].value || 0)}` }, TIP),
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: "#555" }, data: ["Count of Target", "Conversion Rate"] },
      grid: { left: 58, right: 76, top: 34, bottom: 74 },
      xAxis: ax({ type: "category", data: MONTH_NAMES, axisLabel: { color: "#777", rotate: 90 } }),
      yAxis: [ax({ type: "value", name: "Count of Target", nameLocation: "middle", nameGap: 40, axisLabel: { color: "#777", formatter: short } }),
              ax({ type: "value", name: "Conversion Rate", nameLocation: "middle", nameGap: 60, splitLine: { show: false }, axisLabel: { color: "#777", formatter: v => (100 * v).toFixed(2) + "%" } })],
      series: [{ name: "Count of Target", type: "bar", barWidth: "62%", itemStyle: { color: T10.orange }, data: months.map(a => a.n) },
               { name: "Conversion Rate", type: "line", yAxisIndex: 1, symbol: "circle", symbolSize: 6, lineStyle: { color: T10.blue, width: 2.5 }, itemStyle: { color: T10.blue },
                 label: { show: true, fontSize: 11, color: "#333", formatter: p => fmtPct(p.value) }, data: months.map(a => a.n ? a.yes / a.n : 0) }]
    });

    // Relationship Between Call Duration and Account Balance: one point per job and result
    const byJT = groupBy(rows, r => B.job[r] + "|" + B.yes[r], custAgg, addCust);
    const pts = t => [...byJT].filter(([k]) => +k.split("|")[1] === t).map(([k, a]) => ({ value: [a.bal, a.dur], job: B.jobs[+k.split("|")[0]], n: a.n }));
    draw("c-scatter", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `<b>${p.data.job}</b> · target ${p.seriesName}<br>Account balance (sum): ${fmtInt(p.data.value[0])}<br>Duration (sum, s): ${fmtInt(p.data.value[1])}<br>Customers: ${fmtInt(p.data.n)}` }, TIP),
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: "#555" } },
      grid: { left: 64, right: 16, top: 30, bottom: 44 },
      xAxis: ax({ type: "value", name: "Account Balance", nameLocation: "middle", nameGap: 26, axisLabel: { color: "#777", formatter: short } }),
      yAxis: ax({ type: "value", name: "Duration", nameLocation: "middle", nameGap: 46, axisLabel: { color: "#777", formatter: short } }),
      series: [{ name: "no", type: "scatter", symbol: "emptyCircle", symbolSize: 10, itemStyle: { color: T10.blue, borderWidth: 1.6 }, data: pts(0) },
               { name: "yes", type: "scatter", symbol: "emptyCircle", symbolSize: 10, itemStyle: { color: T10.orange, borderWidth: 1.6 }, data: pts(1) }]
    });

    // Campaign Outcome Distribution: donut of previous campaign result. Click opens the dataset page (URL action).
    const byL = groupBy(rows, r => B.last[r], custAgg, addCust);
    draw("c-donut", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `Previous result: <b>${p.name}</b><br>Customers: ${fmtInt(p.value)} (${p.percent}%)` }, TIP),
      series: [{ type: "pie", radius: ["24%", "64%"], center: ["50%", "54%"], startAngle: 90,
                 label: { formatter: p => `${p.name}\n${p.percent.toFixed(2)}%`, fontSize: 11, color: "#333" }, labelLine: { length: 6, length2: 4 },
                 data: [...byL].sort((a, b) => a[0] - b[0]).map(([l, a]) => ({ name: B.lasts[l], value: a.n, itemStyle: { color: LAST_COLOR[B.lasts[l]] } })) }]
    });
    onClick("c-donut", () => window.open("https://archive.ics.uci.edu/dataset/222/bank+marketing", "_blank", "noopener"));

    drawAgeMarital("c-agemar1");
  }

  // ------------------------------------------------------------------ BANK ADVANCED
  function renderBankAdv() {
    const rows = bankRows();
    // Subscription Contribution by Occupation: treemap job -> education, size = subscriptions, colour = conversion rate
    const byJE = groupBy(rows, r => B.job[r] + "|" + B.edu[r], custAgg, addCust);
    const byJob = new Map(); let rmin = 1, rmax = 0;
    for (const [k, a] of byJE) {
      if (!a.yes) continue;
      const [j, e] = k.split("|").map(Number), rate = a.yes / a.n; rmin = Math.min(rmin, rate); rmax = Math.max(rmax, rate);
      if (!byJob.has(j)) byJob.set(j, []);
      byJob.get(j).push({ name: B.jobs[j], edu: B.edus[e], value: a.yes, rate, n: a.n });
    }
    const subTotal = rows.reduce((a, r) => a + B.yes[r], 0);
    const tdata = [...byJob].map(([j, ch]) => ({ name: B.jobs[j], children: ch }));
    tdata.forEach(g => g.children.forEach(c => { c.itemStyle = { color: lerpColor(GRAD.green, (c.rate - rmin) / ((rmax - rmin) || 1)) }; }));
    draw("c-subtree", {
      tooltip: Object.assign({ formatter: p => p.data.rate === undefined ? `<b>${p.name}</b><br>Subscriptions: ${fmtInt(p.value)}` :
        `<b>${p.data.name}</b> · ${p.data.edu}<br>Subscriptions: ${fmtInt(p.value)}<br>Conversion rate: ${fmtPct(p.data.rate)}<br>Customers: ${fmtInt(p.data.n)}` }, TIP),
      series: [{ type: "treemap", roam: false, nodeClick: false, breadcrumb: { show: false }, top: 4, left: 0, width: "100%", height: "100%", sort: "desc",
                 levels: [{ itemStyle: { borderColor: "#fff", borderWidth: 3, gapWidth: 3 } }, { itemStyle: { gapWidth: 1, borderWidth: 0 } }],
                 label: { show: true, position: "insideTopLeft", fontSize: 12, color: "#fff", formatter: p => p.data.rate === undefined || p.value < subTotal * 0.025 ? "" : `${p.data.name}\n${fmtInt(p.value)}\n${fmtPct(p.data.rate)}` },
                 data: tdata }]
    });

    // Monthly Campaign Performance: conversion line, coloured by value
    const byM = groupBy(rows, r => B.month[r], custAgg, addCust);
    const m = B.months.map((_, i) => { const a = byM.get(i); return a && a.n ? a.yes / a.n : 0; });
    draw("c-mline", {
      tooltip: Object.assign({ trigger: "axis", formatter: ps => `<b>${ps[0].name}</b><br>Conversion rate: ${fmtPct(ps[0].value)}` }, TIP),
      grid: { left: 72, right: 30, top: 34, bottom: 30 },
      visualMap: { show: false, dimension: 1, min: Math.min(...m), max: Math.max(...m, 0.001), inRange: { color: ["#a9cde8", "#2a5783"] } },
      xAxis: ax({ type: "category", data: MONTH_NAMES.map(x => x.length > 7 ? x.slice(0, 6) + ".." : x), splitLine: { show: false }, axisLabel: { color: "#777", interval: 0, fontSize: 10.5 } }),
      yAxis: ax({ type: "value", name: "Conversion Rate", nameLocation: "middle", nameGap: 58, axisLabel: { color: "#777", formatter: v => (100 * v).toFixed(2) + "%" } }),
      series: [{ type: "line", data: m, symbol: "circle", symbolSize: 6, lineStyle: { width: 2.5 },
                 label: { show: true, fontSize: 11, color: "#333", formatter: p => fmtPct(p.value) } }]
    });

    // Customer Portfolio by Occupation: pie of customers by job
    const byJob2 = groupBy(rows, r => B.job[r], custAgg, addCust);
    draw("c-portfolio", {
      tooltip: Object.assign({ trigger: "item", formatter: p => `<b>${p.name}</b><br>Customers: ${fmtInt(p.value)} (${p.percent}%)` }, TIP),
      series: [{ type: "pie", radius: "58%", center: ["50%", "55%"], startAngle: 90,
                 label: { fontSize: 11, color: "#333", formatter: p => p.percent >= 2.5 ? `${p.name}\n${p.percent.toFixed(2)}%` : "" }, labelLine: { length: 8, length2: 6 },
                 data: [...byJob2].sort((a, b) => a[0] - b[0]).map(([j, a]) => ({ name: B.jobs[j], value: a.n, itemStyle: { color: T20[j % 20] } })) }]
    });

    // Average Account Balance by Job and Marital Status: highlight table
    const byJM = groupBy(rows, r => B.job[r] + "|" + B.marital[r], custAgg, addCust);
    const cells = [...byJM].map(([k, a]) => { const [j, mm] = k.split("|").map(Number); return { value: [mm, j, a.bal / a.n], n: a.n }; });
    const vals = cells.map(c => c.value[2]);
    draw("c-bal", {
      tooltip: Object.assign({ formatter: p => `${B.jobs[p.data.value[1]]} · ${B.maritals[p.data.value[0]]}<br>Average balance: <b>${fmtInt(p.data.value[2])}</b><br>Customers: ${fmtInt(p.data.n)}` }, TIP),
      grid: { left: 104, right: 8, top: 34, bottom: 4 },
      xAxis: ax({ type: "category", position: "top", data: B.maritals, name: "Marital Status", nameLocation: "middle", nameGap: 22, splitLine: { show: false }, axisLine: { show: false } }),
      yAxis: ax({ type: "category", data: B.jobs, inverse: true, name: "Job", nameLocation: "start", splitLine: { show: false }, axisLine: { show: false } }),
      visualMap: { show: false, dimension: 2, min: Math.min(...vals), max: Math.max(...vals), inRange: { color: GRAD.balance } },
      series: [{ type: "heatmap", data: cells, itemStyle: { borderColor: "#fff", borderWidth: 1 },
                 label: { show: true, fontSize: 11, color: "#222", formatter: p => fmtInt(p.data.value[2]) } }]
    });

    drawAgeMarital("c-agemar2");
  }

  // ------------------------------------------------------------------ KPIs, filter bars, tabs
  function renderKPIs(kind, list) {
    document.querySelectorAll(`[data-kpis="${kind}"]`).forEach(box => {
      box.textContent = "";
      list.forEach(([v, l, title]) => {
        const k = document.createElement("div"); k.className = "kpi";
        const a = document.createElement("div"); a.className = "v"; a.textContent = v; if (title) a.title = title;
        const b = document.createElement("div"); b.className = "l"; b.textContent = l;
        k.append(a, b); box.appendChild(k);
      });
    });
  }
  function chip(box, text, onRemove) {
    const c = document.createElement("span"); c.className = "chip"; c.append(text);
    const x = document.createElement("button"); x.type = "button"; x.textContent = "×"; x.setAttribute("aria-label", "Remove filter " + text);
    x.addEventListener("click", onRemove); c.appendChild(x); box.appendChild(c);
  }
  function buildChecks(box, items, state, onChange) {
    box.textContent = "";
    const all = document.createElement("label"); const ai = document.createElement("input"); ai.type = "checkbox";
    ai.checked = state.size === items.length; all.append(ai, "(All)"); box.appendChild(all);
    ai.addEventListener("change", () => { state.clear(); if (ai.checked) items.forEach(([v]) => state.add(v)); onChange(); });
    items.forEach(([v, text]) => {
      const l = document.createElement("label"); const i = document.createElement("input"); i.type = "checkbox"; i.checked = state.has(v);
      i.addEventListener("change", () => { i.checked ? state.add(v) : state.delete(v); onChange(); });
      l.append(i, text); box.appendChild(l);
    });
  }

  function renderIns() {
    buildChecks(document.getElementById("ins-types"), I.types.map((t, i) => [i, t]), IS.types, renderIns);
    const chips = document.getElementById("ins-chips"); chips.textContent = "";
    if (IS.age !== null) chip(chips, "Age band: " + I.ages[IS.age], () => { IS.age = null; renderIns(); });
    if (IS.day !== null) chip(chips, "Day: " + dayLabel(IS.day) + ", 2015", () => { IS.day = null; renderIns(); });
    renderKPIs("ins", insKPIs(insRows()));
    if (current === "ins-main") renderInsMain(); else renderInsAdv();
  }
  function renderBank() {
    buildChecks(document.getElementById("bank-targets"), [[0, "no"], [1, "yes"]], BS.targets, renderBank);
    const chips = document.getElementById("bank-chips"); chips.textContent = "";
    if (BS.age !== null) chip(chips, `Age ${B.ages[BS.age]} · ${B.maritals[BS.marital]}`, () => { BS.age = null; BS.marital = null; renderBank(); });
    renderKPIs("bank", bankKPIs(bankRows()));
    if (current === "bank-main") renderBankMain(); else renderBankAdv();
  }
  document.getElementById("ins-reset").addEventListener("click", () => { IS.types = new Set(I.types.map((_, i) => i)); IS.age = null; IS.day = null; renderIns(); });
  document.getElementById("bank-reset").addEventListener("click", () => { BS.targets = new Set([0, 1]); BS.age = null; BS.marital = null; renderBank(); });

  const VIEWS = ["ins-main", "ins-adv", "bank-main", "bank-adv"];
  let current = "ins-main";
  function show(view) {
    if (!VIEWS.includes(view)) view = "ins-main";
    current = view;
    VIEWS.forEach(v => { document.getElementById(v).hidden = v !== view; });
    document.querySelectorAll("nav.tabs a").forEach(a => a.setAttribute("aria-current", a.getAttribute("href") === "#" + view ? "page" : "false"));
    const ins = view.startsWith("ins");
    document.getElementById("ins-filters").hidden = !ins; document.getElementById("bank-filters").hidden = ins;
    document.getElementById("about-ins").hidden = !ins; document.getElementById("about-bank").hidden = ins;
    Object.values(charts).forEach(c => c.resize());
    ins ? renderIns() : renderBank();
  }
  window.addEventListener("hashchange", () => show(location.hash.slice(1)));
  let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { Object.values(charts).forEach(c => c.resize()); show(current); }, 150); });
  show(location.hash.slice(1) || "ins-main");
})();
