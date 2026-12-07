/* Leznard web app. No build step: this file talks to the JSON API under /api/v1/ with the signed-in session. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => Number(v || 0);
  const money = (v) => "₦" + num(v).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const today = () => new Date().toISOString().slice(0, 10);
  const label = (s) => String(s || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  const state = { me: null, org: store.get("leznard.org"), banks: null };

  /* ---------- API ---------- */

  const cookie = (name) => (document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)")) || [])[1] || "";

  function flatten(x, key) {
    if (x == null) return [];
    if (typeof x === "string") return [key && !["message", "detail", "details", "error", "non_field_errors", "__all__"].includes(key) ? `${label(key)}: ${x}` : x];
    if (Array.isArray(x)) return x.flatMap((i) => flatten(i, key));
    return Object.entries(x).flatMap(([k, v]) => flatten(v, k));
  }

  async function api(path, { method = "GET", body } = {}) {
    const headers = { Accept: "application/json" };
    if (state.org) headers["X-Organization-ID"] = state.org;
    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      headers["X-CSRFToken"] = cookie("csrftoken");
    }
    let res;
    try {
      res = await fetch("/api/v1" + path, { method, headers, credentials: "same-origin", body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw Object.assign(new Error("You appear to be offline. Check your connection and try again."), { offline: true });
    }
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const text = flatten(data).join(" ") || `Something went wrong (${res.status}).`;
      throw Object.assign(new Error(text), { status: res.status });
    }
    return data;
  }

  const toast = (msg) => {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 3200);
  };

  const can = (code) => !!state.me && state.me.permissions.includes(code);

  /* ---------- small UI helpers ---------- */

  function dialog(title, bodyHtml, onSubmit, submitLabel = "Save") {
    const d = document.createElement("dialog");
    d.innerHTML = `<form method="dialog"><h2 style="margin-top:0">${esc(title)}</h2>${bodyHtml}
      <div class="error" data-err></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="ghost" data-cancel>Cancel</button>
      <button type="submit">${esc(submitLabel)}</button></div></form>`;
    document.body.appendChild(d);
    const close = () => { d.close(); d.remove(); };
    $("[data-cancel]", d).onclick = close;
    d.addEventListener("cancel", () => d.remove());
    $("form", d).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("button[type=submit]", d);
      btn.disabled = true;
      $("[data-err]", d).textContent = "";
      try {
        await onSubmit(Object.fromEntries(new FormData(e.target)), d);
        close();
      } catch (err) {
        $("[data-err]", d).textContent = err.message;
        btn.disabled = false;
      }
    };
    d.showModal();
    const first = $("input,select", d);
    if (first) first.focus();
    return d;
  }

  const field = (name, text, attrs = "") => `<label>${esc(text)}<input name="${name}" ${attrs}></label>`;
  const select = (name, text, options, attrs = "") =>
    `<label>${esc(text)}<select name="${name}" ${attrs}>${options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</select></label>`;
  const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== ""));
  const empty = (text) => `<div class="empty">${text}</div>`;
  const stat = (title, value, sub = "") => `<div class="card"><h3>${esc(title)}</h3><div class="big">${value}</div>${sub ? `<div class="muted">${sub}</div>` : ""}</div>`;
  const pill = (text, kind = "") => `<span class="pill ${kind}">${esc(label(text))}</span>`;

  async function bankOptions() {
    if (!state.banks) state.banks = await api("/bank-accounts/");
    const active = state.banks.filter((b) => b.is_active);
    if (!active.length) throw new Error("Add a bank or cash account under Money first, so we know where the payment goes.");
    return active.map((b) => [b.ledger_account_id, `${b.name} (${b.kind})`]);
  }

  /* ---------- sign in ---------- */

  function authScreen(mode = "login") {
    const reg = mode === "register";
    $("#app").innerHTML = `<div class="auth"><div class="logo">Leznard</div><div class="card">
      <h1>${reg ? "Create your company" : "Sign in"}</h1>
      <p class="muted" style="margin-top:0">${reg ? "Set up in a minute. You can run everything yourself." : "Welcome back."}</p>
      <form id="auth">
        ${reg ? field("full_name", "Your name", "required autocomplete=name") + field("company_name", "Company name", "required") : ""}
        ${field("email", "Email", "type=email required autocomplete=email")}
        ${field("password", "Password", `type=password required minlength=${reg ? 10 : 1} autocomplete=${reg ? "new-password" : "current-password"}`)}
        <div class="error" id="autherr"></div>
        <button>${reg ? "Create company" : "Sign in"}</button>
      </form></div>
      <div class="switch">${reg ? 'Already have an account? <a href="#/login">Sign in</a>' : 'New here? <a href="#/register">Create a company</a>'}</div></div>`;
    $("#auth").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#auth button");
      btn.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(e.target));
        data.email = data.email.trim().toLowerCase();
        const res = await api(reg ? "/register/" : "/login/", { method: "POST", body: data });
        if (reg) { state.org = res.organization.id; store.set("leznard.org", state.org); }
        location.hash = "#/";
        await boot();
      } catch (err) {
        $("#autherr").textContent = err.message;
        btn.disabled = false;
      }
    };
  }

  /* ---------- shell ---------- */

  const NAV = [
    ["#/", "Home", () => true],
    ["#/properties", "Properties", () => can("properties.property.view")],
    ["#/rent", "Rent", () => can("properties.lease.view")],
    ["#/projects", "Projects", () => can("construction.project.view")],
    ["#/money", "Money", () => can("banking.account.view")],
  ];

  function shell(active, html) {
    const orgs = state.me.organizations;
    $("#app").innerHTML = `<div class="shell"><nav class="side"><div class="logo">Leznard</div>
      ${NAV.filter(([, , ok]) => ok()).map(([h, t]) => `<a href="${h}" class="${h === active ? "on" : ""}">${t}</a>`).join("")}
      <div class="spacer"></div>
      ${orgs.length > 1 ? `<select id="org" aria-label="Company">${orgs.map((o) => `<option value="${esc(o.id)}" ${o.id === state.org ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>` : `<div class="who muted" style="color:inherit;opacity:.8;padding:.25rem .5rem">${esc(orgs[0]?.name || "")}</div>`}
      <div class="who" style="padding:.25rem .5rem;opacity:.7;font-size:.8rem;overflow:hidden;text-overflow:ellipsis">${esc(state.me.email)}</div>
      <button id="logout">Sign out</button></nav><main>${html}</main></div>`;
    const sel = $("#org");
    if (sel) sel.onchange = () => { state.org = sel.value; store.set("leznard.org", state.org); state.banks = null; route(); };
    $("#logout").onclick = async () => { try { await api("/logout/", { method: "POST", body: {} }); } catch { /* already out */ } state.me = null; location.hash = "#/login"; route(); };
  }

  /* ---------- pages ---------- */

  async function home() {
    const parts = [];
    const [summary, owed] = await Promise.all([
      can("reports.report.view") ? api("/reports/owner-summary/") : null,
      can("properties.lease.view") ? api("/reports/rent-owed/?overdue=1") : null,
    ]);
    if (summary) {
      const { units, rent, money: m } = summary;
      parts.push(`<h2>This month</h2><div class="grid">
        ${stat("Money in", money(m.money_in), "received")}
        ${stat("Money out", money(m.money_out), "paid")}
        ${stat("Net", `<span class="${num(m.net) < 0 ? "bad" : "good"}">${money(m.net)}</span>`)}
        ${stat("Customers owe you", money(m.customers_owe_you))}
        ${stat("You owe suppliers", money(m.you_owe_suppliers))}</div>`);
      if (units.total) parts.push(`<h2>Properties</h2><div class="grid">
        ${stat("Occupancy", `${units.occupancy_percent}%`, `${units.occupied} of ${units.total} units let`)}
        ${stat("Rent collected", money(rent.collected_this_month), `of ${money(rent.invoiced_this_month)} billed`)}
        ${stat("Rent owed now", money(rent.owed_now), `${rent.tenants_with_arrears} tenant(s) behind`)}
        ${stat("Overdue", `<span class="${num(rent.overdue_now) ? "bad" : ""}">${money(rent.overdue_now)}</span>`)}</div>`);
    }
    if (owed && owed.length) {
      parts.push(`<h2>Late rent</h2>${rentTable(owed.slice(0, 5))}${owed.length > 5 ? '<p><a href="#/rent">See all</a></p>' : ""}`);
    }
    if (!parts.length) parts.push(empty("Nothing to show yet. Add a property or a project to get started."));
    shell("#/", `<h1>Home</h1><p class="muted" style="margin-top:0">How your business is doing.</p>${parts.join("")}`);
    wireRentPay();
  }

  /* properties */

  async function properties() {
    const list = await api("/properties/");
    const add = can("properties.property.manage") ? '<button id="add">Add property</button>' : "";
    shell("#/properties", `<div class="row between"><h1>Properties</h1>${add}</div>
      ${list.length ? `<div class="grid">${list.map((p) => `<a class="card" href="#/properties/${p.id}"><h3>${esc(label(p.property_type))}</h3>
        <div style="font-weight:600">${esc(p.name)}</div><div class="muted">${esc(p.city)}${p.state ? ", " + esc(p.state) : ""}</div>
        <div style="margin-top:.5rem">${p.unit_count} unit(s), ${p.vacant_units} vacant</div></a>`).join("")}</div>`
        : empty("No properties yet. Add your first one to start tracking units, tenants and rent.")}`);
    const btn = $("#add");
    if (btn) btn.onclick = () => dialog("Add property",
      `<div class="fields">${field("name", "Name", "required")}${select("property_type", "Type", [["residential", "Residential"], ["commercial", "Commercial"], ["mixed", "Mixed use"], ["industrial", "Industrial"], ["land", "Land"]])}
       ${field("address_line", "Address", "required")}${field("city", "City", "required")}${field("state", "State")}</div>`,
      async (d) => { const p = await api("/properties/", { method: "POST", body: clean(d) }); location.hash = "#/properties/" + p.id; });
  }

  async function property(id) {
    const month = today().slice(0, 8);
    const start = month + "01";
    const [p, units, profit] = await Promise.all([
      api(`/properties/${id}/`),
      api(`/properties/${id}/units/`),
      can("properties.profitability.view") ? api(`/properties/${id}/profitability/?start=${start}&end=${today()}`).catch(() => null) : null,
    ]);
    const canEdit = can("properties.property.manage");
    shell("#/properties", `<p><a href="#/properties">← Properties</a></p><div class="row between"><div><h1>${esc(p.name)}</h1>
      <div class="muted">${esc(p.address_line)}, ${esc(p.city)} ${p.state ? esc(p.state) : ""}</div></div>
      ${canEdit ? '<button id="addunit">Add unit</button>' : ""}</div>
      ${profit ? `<h2>This month so far</h2><div class="grid">${stat("Rent billed", money(profit.rent_billed))}${stat("Rent collected", money(profit.rent_collected))}
        ${stat("Running costs", money(profit.operating_expenses))}${stat("Net income", `<span class="${num(profit.net_operating_income) < 0 ? "bad" : "good"}">${money(profit.net_operating_income)}</span>`)}</div>` : ""}
      <h2>Units</h2>${units.length ? `<div class="scroll"><table><thead><tr><th>Unit</th><th>Type</th><th>Status</th><th class="num">Rent</th></tr></thead><tbody>
        ${units.map((u) => `<tr><td>${esc(u.label)}</td><td>${esc(label(u.unit_type))}${u.bedrooms ? ` · ${u.bedrooms} bed` : ""}</td>
        <td>${pill(u.occupancy_status, u.occupancy_status === "occupied" ? "good" : "")}</td><td class="num">${u.rent_amount ? money(u.rent_amount) : "—"}</td></tr>`).join("")}</tbody></table></div>`
        : empty("No units yet. Add the flats, shops or rooms you let out.")}`);
    const btn = $("#addunit");
    if (btn) btn.onclick = () => dialog("Add unit",
      `<div class="fields">${field("label", "Name or number", "required")}${select("unit_type", "Type", [["flat", "Flat / apartment"], ["house", "House"], ["room", "Room"], ["shop", "Shop"], ["office", "Office"], ["warehouse", "Warehouse"], ["other", "Other"]])}
       ${field("bedrooms", "Bedrooms", "type=number min=0")}${field("rent_amount", "Asking rent (₦)", "type=number min=0 step=0.01")}</div>`,
      async (d) => { await api(`/properties/${id}/units/`, { method: "POST", body: clean(d) }); toast("Unit added"); route(); });
  }

  /* rent */

  function rentTable(rows) {
    return `<div class="scroll"><table><thead><tr><th>Tenant</th><th>Property</th><th>Due</th><th class="num">Owed</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${esc(r.tenant)}</td><td>${esc(r.property)} · ${esc(r.unit)}</td>
      <td>${esc(r.due_date)} ${r.days_overdue ? pill(r.days_overdue + " days late", "bad") : ""}</td><td class="num">${money(r.amount_due)}</td>
      <td>${can("properties.payment.record") ? `<button class="small" data-pay="${r.charge_id}" data-due="${r.amount_due}" data-who="${esc(r.tenant)}">Record payment</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function wireRentPay() {
    document.querySelectorAll("[data-pay]").forEach((b) => {
      b.onclick = async () => {
        let banks;
        try { banks = await bankOptions(); } catch (e) { return toast(e.message); }
        dialog(`Payment from ${b.dataset.who}`,
          `<div class="fields">${field("amount", "Amount (₦)", `type=number step=0.01 min=0.01 value="${esc(b.dataset.due)}" required`)}
           ${select("account", "Paid into", banks)}${field("payment_date", "Date", `type=date value="${today()}"`)}</div>`,
          async (d) => { await api(`/rent-charges/${b.dataset.pay}/pay/`, { method: "POST", body: clean(d) }); toast("Payment recorded"); route(); },
          "Record payment");
      };
    });
  }

  async function rent() {
    const rows = await api("/reports/rent-owed/");
    const total = rows.reduce((s, r) => s + num(r.amount_due), 0);
    shell("#/rent", `<h1>Rent</h1><p class="muted" style="margin-top:0">Everything tenants still owe, oldest first.</p>
      <div class="grid">${stat("Total owed", money(total), `${rows.length} invoice(s)`)}
      ${stat("Overdue", money(rows.filter((r) => r.days_overdue).reduce((s, r) => s + num(r.amount_due), 0)))}</div>
      <h2>Unpaid rent</h2>${rows.length ? rentTable(rows) : empty("All rent is paid up. 🎉")}`);
    wireRentPay();
  }

  /* projects */

  async function projects() {
    const list = await api("/projects/");
    shell("#/projects", `<div class="row between"><h1>Projects</h1>${can("construction.project.manage") ? '<button id="add">New project</button>' : ""}</div>
      ${list.length ? `<div class="grid">${list.map((p) => `<a class="card" href="#/projects/${p.id}"><h3>${esc(p.code)} · ${esc(label(p.status))}</h3>
        <div style="font-weight:600">${esc(p.name)}</div><div class="muted">${esc(p.client_name)}</div>
        <div style="margin-top:.5rem" class="big">${money(p.contract_value)}</div></a>`).join("")}</div>`
        : empty("No projects yet. Add a project to track its budget, costs, bill of quantities and what the client owes.")}`);
    const btn = $("#add");
    if (btn) btn.onclick = async () => {
      const clients = await api("/contacts/?role=customer");
      dialog("New project",
        `<div class="fields">${field("code", "Project code", "required placeholder=P-001")}${field("name", "Project name", "required")}
         ${clients.length ? select("client", "Client", clients.map((c) => [c.id, c.display_name])) : ""}
         ${field("new_client", clients.length ? "…or a new client" : "Client name", clients.length ? "" : "required")}
         ${field("contract_value", "Contract value (₦)", "type=number min=0 step=0.01")}
         ${field("client_retention_percent", "Client retention (%)", "type=number min=0 max=100 step=0.01 value=0")}</div>`,
        async (d) => {
          let client = d.client;
          if (d.new_client && d.new_client.trim()) {
            const c = await api("/contacts/", { method: "POST", body: { display_name: d.new_client.trim() } });
            await api(`/contacts/${c.id}/roles/`, { method: "POST", body: { role: "customer" } });
            client = c.id;
          }
          if (!client) throw new Error("Choose or enter a client.");
          const { new_client, ...rest } = d;
          const p = await api("/projects/", { method: "POST", body: clean({ ...rest, client }) });
          location.hash = "#/projects/" + p.id;
        });
    };
  }

  async function project(id, tab = "overview") {
    const s = await api(`/projects/${id}/summary/`);
    const tabs = [["overview", "Overview"], ["boq", "Bill of quantities"], ["invoices", "Invoices"]];
    let body = "";
    if (tab === "boq") body = await boqTab(id, s);
    else if (tab === "invoices") body = await invoicesTab(id);
    else body = overviewTab(s);
    shell("#/projects", `<p><a href="#/projects">← Projects</a></p><div class="row between"><div><h1>${esc(s.name)}</h1><span class="muted">${esc(s.code)} · ${esc(label(s.status))}</span></div></div>
      <div class="tabs">${tabs.map(([k, t]) => `<a href="#/projects/${id}/${k}" class="${k === tab ? "on" : ""}">${t}</a>`).join("")}</div>${body}`);
    wireProject(id, tab);
  }

  function overviewTab(s) {
    const c = s.contract, k = s.costs, pr = s.profit || {};
    return `<div class="grid">
      ${stat("Contract value", money(c.current_value), c.approved_variations !== "0.00" ? `incl. ${money(c.approved_variations)} variations` : "")}
      ${stat("Billed so far", money(c.billed_to_date), `${money(c.left_to_bill)} left to bill`)}
      ${stat("Client owes you", money(c.client_owes))}
      ${stat("Client is holding back", money(c.retention_held_by_client), "retention")}
      ${stat("Spent so far", money(k.cost_to_date), `of ${money(k.budget_total)} budget`)}
      ${stat("Profit so far", `<span class="${num(pr.profit_to_date) < 0 ? "bad" : "good"}">${money(pr.profit_to_date)}</span>`)}</div>
      ${s.budget_lines.length ? `<h2>Budget</h2><div class="scroll"><table><thead><tr><th>Item</th><th class="num">Budget</th><th class="num">Spent</th><th style="width:25%">Used</th></tr></thead><tbody>
        ${s.budget_lines.map((l) => `<tr><td>${esc(l.description)} <span class="muted">${esc(label(l.cost_type))}</span></td><td class="num">${money(l.budget)}</td>
        <td class="num ${l.over_budget ? "bad" : ""}">${money(l.actual)}</td><td><div class="bar"><i style="width:${Math.min(100, num(l.percent_used))}%;${l.over_budget ? "background:var(--bad)" : ""}"></i></div></td></tr>`).join("")}</tbody></table></div>` : ""}`;
  }

  async function boqTab(id, s) {
    const data = await api(`/projects/${id}/boq/`);
    const b = data.summary;
    const canEdit = can("construction.project.manage"), canValue = can("construction.payment.record");
    return `<div class="grid">${stat("Bill total", money(b.total))}${stat("Work done", money(b.work_done_to_date), `${b.percent_complete}% complete`)}
      ${stat("Retention", `${esc(s.contract ? "" : "")}${money(s.contract.retention_held_by_client)}`, "held by client")}</div>
      <div class="row" style="margin:1rem 0">${canEdit ? '<button id="additem">Add item</button><button id="paste" class="ghost">Paste from spreadsheet</button>' : ""}
      ${canValue && data.items.length ? '<button id="value" class="ghost">New valuation</button>' : ""}</div>
      ${data.items.length ? `<div class="scroll"><table><thead><tr><th>No.</th><th>Description</th><th>Unit</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th><th class="num">Done</th></tr></thead><tbody>
        ${data.items.map((i) => `<tr><td>${esc(i.item_no)}</td><td>${esc(i.description)}${i.section ? ` <span class="muted">${esc(i.section)}</span>` : ""}</td><td>${esc(i.unit)}</td>
        <td class="num">${num(i.quantity)}</td><td class="num">${money(i.rate)}</td><td class="num">${money(i.amount)}</td><td class="num">${num(i.quantity_done)}</td></tr>`).join("")}</tbody></table></div>`
        : empty("No bill of quantities yet. Add items one by one, or paste the whole bill from a spreadsheet.")}
      <script type="application/json" id="boqdata">${JSON.stringify(data.items).replace(/</g, "\\u003c")}</script>`;
  }

  async function invoicesTab(id) {
    const rows = await api(`/projects/${id}/invoices/`);
    const canPay = can("construction.payment.record");
    return rows.length ? `<div class="scroll"><table><thead><tr><th>Invoice</th><th>Status</th><th class="num">Total</th><th class="num">Retention held</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${esc(r.number || "Draft")} <span class="muted">${esc(r.description)}</span></td><td>${pill(r.status, r.status === "posted" ? "good" : "")}</td>
      <td class="num">${money(r.total)}</td><td class="num">${money(r.retention_held)}</td>
      <td>${canPay && r.status === "posted" ? `<button class="small" data-receive="${r.id}">Record payment</button>
        ${num(r.retention_held) > 0 ? `<button class="small ghost" data-release="${r.id}" data-held="${r.retention_held}">Retention released</button>` : ""}` : ""}</td></tr>`).join("")}</tbody></table></div>`
      : empty("No invoices yet. A valuation from the bill of quantities creates one for you.");
  }

  function wireProject(id, tab) {
    const refresh = () => route();
    const add = $("#additem");
    if (add) add.onclick = () => dialog("Add bill item",
      `<div class="fields">${field("item_no", "Item no.", "required")}${field("section", "Section")}${field("description", "Description", "required")}${field("unit", "Unit", "required placeholder=m3")}
       ${field("quantity", "Quantity", "type=number step=0.001 min=0.001 required")}${field("rate", "Rate (₦)", "type=number step=0.01 min=0 required")}</div>`,
      async (d) => { await api(`/projects/${id}/boq/`, { method: "POST", body: clean(d) }); toast("Item added"); refresh(); });
    const paste = $("#paste");
    if (paste) paste.onclick = () => dialog("Paste bill from a spreadsheet",
      `<p class="muted" style="margin-top:0">One item per line, columns separated by tabs (copy straight from Excel): item no., description, unit, quantity, rate, and optionally section.</p>
       <label>Rows<textarea name="rows" rows="9" required style="width:100%"></textarea></label>`,
      async (d) => {
        const items = d.rows.split(/\r?\n/).filter((l) => l.trim()).map((line, n) => {
          const c = line.split("\t").map((x) => x.trim());
          if (c.length < 5) throw new Error(`Line ${n + 1} needs at least 5 columns separated by tabs.`);
          const clean2 = (x) => x.replace(/[₦,\s]/g, "");
          return { item_no: c[0], description: c[1], unit: c[2], quantity: clean2(c[3]), rate: clean2(c[4]), section: c[5] || "" };
        });
        await api(`/projects/${id}/boq/`, { method: "POST", body: { items } });
        toast(`${items.length} items added`);
        refresh();
      }, "Add items");
    const val = $("#value");
    if (val) val.onclick = () => {
      const items = JSON.parse($("#boqdata").textContent);
      dialog("New valuation",
        `<p class="muted" style="margin-top:0">Enter the total quantity completed to date for each item. Only work not yet billed goes on the invoice.</p>
         <div class="scroll"><table><thead><tr><th>Item</th><th class="num">Bill qty</th><th>Done to date</th></tr></thead><tbody>
         ${items.map((i) => `<tr><td>${esc(i.item_no)} ${esc(i.description)}</td><td class="num">${num(i.quantity)} ${esc(i.unit)}</td>
         <td><input name="q_${i.id}" type="number" step="0.001" min="${num(i.quantity_done)}" max="${num(i.quantity)}" value="${num(i.quantity_done)}" style="margin:0;min-width:6rem"></td></tr>`).join("")}</tbody></table></div>
         <div class="fields" style="margin-top:.75rem">${field("valuation_date", "Valuation date", `type=date value="${today()}"`)}</div>`,
        async (d) => {
          const measurements = {};
          items.forEach((i) => { const v = d["q_" + i.id]; if (v !== "" && num(v) !== num(i.quantity_done)) measurements[i.id] = v; });
          if (!Object.keys(measurements).length) throw new Error("Change at least one quantity to value new work.");
          const v = await api(`/projects/${id}/valuations/`, { method: "POST", body: { measurements, valuation_date: d.valuation_date } });
          toast(`Valuation ${v.number} billed: ${money(v.amount)}`);
          location.hash = `#/projects/${id}/invoices`;
        }, "Create invoice");
    };
    document.querySelectorAll("[data-receive]").forEach((b) => {
      b.onclick = async () => {
        let banks;
        try { banks = await bankOptions(); } catch (e) { return toast(e.message); }
        dialog("Client payment", `<div class="fields">${select("account", "Paid into", banks)}${field("amount", "Amount (₦, blank = all due now)", "type=number step=0.01 min=0.01")}${field("payment_date", "Date", `type=date value="${today()}"`)}</div>`,
          async (d) => { await api(`/project-invoices/${b.dataset.receive}/receive/`, { method: "POST", body: clean(d) }); toast("Payment recorded"); refresh(); }, "Record payment");
      };
    });
    document.querySelectorAll("[data-release]").forEach((b) => {
      b.onclick = async () => {
        let banks;
        try { banks = await bankOptions(); } catch (e) { return toast(e.message); }
        dialog("Retention released by client", `<div class="fields">${select("account", "Paid into", banks)}${field("amount", "Amount (₦)", `type=number step=0.01 min=0.01 value="${esc(b.dataset.held)}"`)}${field("payment_date", "Date", `type=date value="${today()}"`)}</div>`,
          async (d) => { await api(`/project-invoices/${b.dataset.release}/release-retention/`, { method: "POST", body: clean(d) }); toast("Retention recorded"); refresh(); }, "Record");
      };
    });
  }

  /* money */

  async function moneyPage() {
    const rows = await api("/bank-accounts/balances/");
    const total = rows.reduce((s, r) => s + num(r.ledger_balance_base_currency), 0);
    shell("#/money", `<h1>Money</h1><p class="muted" style="margin-top:0">Your bank and cash accounts.</p>
      <div class="grid">${stat("Total cash and bank", money(total))}</div>
      <h2>Accounts</h2>${rows.length ? `<div class="grid">${rows.map((r) => `<div class="card"><h3>${esc(label(r.kind))}${r.bank_name ? " · " + esc(r.bank_name) : ""}</h3>
        <div style="font-weight:600">${esc(r.name)}</div><div class="big">${money(r.ledger_balance_base_currency)}</div>
        ${r.unmatched_statement_transactions ? `<div class="muted">${r.unmatched_statement_transactions} bank line(s) to match</div>` : ""}</div>`).join("")}</div>`
        : empty("No accounts yet.")}
      ${can("banking.account.manage") ? '<p><button id="addbank">Add account</button></p>' : ""}`);
    const btn = $("#addbank");
    if (btn) btn.onclick = () => dialog("Add bank or cash account",
      `<div class="fields">${field("name", "Name", "required placeholder='GTBank current'")}${select("kind", "Kind", [["bank", "Bank account"], ["cash", "Cash on hand"]])}
       ${field("bank_name", "Bank")}${field("account_number", "Account number")}</div>`,
      async (d) => { await api("/bank-accounts/", { method: "POST", body: clean(d) }); state.banks = null; toast("Account added"); route(); });
  }

  /* ---------- router ---------- */

  async function route() {
    if (!state.me) return authScreen(location.hash === "#/register" ? "register" : "login");
    const [, a, b, c] = location.hash.split("/");
    try {
      if (!a) await home();
      else if (a === "properties") await (b ? property(b) : properties());
      else if (a === "rent") await rent();
      else if (a === "projects") await (b ? project(b, c) : projects());
      else if (a === "money") await moneyPage();
      else await home();
    } catch (err) {
      if (err.status === 401 || err.status === 403 && !state.me.permissions.length) { state.me = null; return authScreen(); }
      shell(location.hash.split("/").slice(0, 2).join("/") || "#/", `<div class="empty">${err.status === 403 ? "You don't have access to this." : esc(err.message)}</div>`);
    }
    window.scrollTo(0, 0);
  }

  async function boot() {
    try {
      state.me = await api("/me/");
      const ids = state.me.organizations.map((o) => o.id);
      if (!ids.includes(state.org)) state.org = state.me.active_organization || ids[0] || null;
      if (state.org) {
        store.set("leznard.org", state.org);
        state.me = await api("/me/"); // reload permissions for the chosen company
      }
    } catch (err) {
      state.me = null;
    }
    route();
  }

  window.addEventListener("hashchange", route);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" }).catch(() => {});
  boot();
})();
