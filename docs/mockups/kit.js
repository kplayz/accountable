/* Sample data, formatting, icons and chart drawing shared by the three mockups.
   Today is Thursday, December 3, 2026. The figures match spec.md section 3.7. */
(function () {
  const TODAY = '2026-12-03';
  const WINDOW_START = '2026-11-03'; // Won and Lost columns show deals closed on or after this date

  const STAGES = [
    { key: 'new', name: 'New', color: '#118AB2', ink: '#0B6E8F', tint: '#DEEFF4', prob: 10, open: true },
    { key: 'qualified', name: 'Qualified', color: '#FFC145', ink: '#946200', tint: '#FFF4DE', prob: 25, open: true },
    { key: 'proposal', name: 'Proposal', color: '#F78C6B', ink: '#B4492A', tint: '#FEEFEA', prob: 50, open: true },
    { key: 'negotiation', name: 'Negotiation', color: '#073B4C', ink: '#073B4C', tint: '#DCE4E6', prob: 75, open: true },
    { key: 'won', name: 'Won', color: '#06D6A0', ink: '#037A5C', tint: '#DCF9F2', prob: 100, open: false },
    { key: 'lost', name: 'Lost', color: '#9DB0B6', ink: '#4E6E78', tint: '#EEF2F3', prob: 0, open: false },
  ];
  const stage = key => STAGES.find(s => s.key === key);

  const D = (stage, name, org, value, close) => ({ stage, name, org, value, close });
  const DEALS = [
    D('new', 'Donor CRM setup', 'Riverside Food Bank', 31500, '2027-01-29'),
    D('new', 'Website accessibility audit', 'Northgate Hotels', 24000, '2027-02-12'),
    D('new', 'Cloud cost review', 'Brightmoor Energy', 42000, '2027-02-27'),
    D('new', 'Ecommerce replatform', 'Larkspur Retail', 78000, '2027-03-06'),
    D('new', 'Staff training program', 'Quillfield Schools', 18500, '2027-03-13'),
    D('new', 'Supply chain dashboard', 'Coldwater Logistics', 96000, '2027-03-31'),
    D('new', 'Data warehouse design', 'Fernhill Bank', 178000, '2027-04-16'),

    D('qualified', 'Booking engine integration', 'Northgate Hotels', 46000, '2026-11-24'),
    D('qualified', 'Managed security retainer', 'Oakridge Credit Union', 60000, '2027-01-15'),
    D('qualified', 'Product analytics setup', 'Pinecrest Software', 38000, '2027-01-22'),
    D('qualified', 'Warehouse scanning rollout', 'Coldwater Logistics', 84500, '2027-02-05'),
    D('qualified', 'Patient portal refresh', 'Westbrook Clinics', 112000, '2027-02-20'),
    D('qualified', 'Grant reporting tool', 'Riverside Food Bank', 22000, '2027-03-03'),
    D('qualified', 'Plant maintenance app', 'Tallis Manufacturing', 150000, '2027-04-02'),

    D('proposal', 'Learning platform rollout', 'Quillfield Schools', 68000, '2026-11-20'),
    D('proposal', 'Security review', 'Oakridge Credit Union', 36000, '2026-12-18'),
    D('proposal', 'Fleet tracking pilot', 'Coldwater Logistics', 54000, '2026-12-23'),
    D('proposal', 'Data platform migration', 'Larkspur Retail', 145000, '2027-01-08'),
    D('proposal', 'Website rebuild', 'Harbor Health', 92000, '2027-01-29'),
    D('proposal', 'Cloud migration phase 2', 'Westbrook Clinics', 103000, '2027-02-26'),

    D('negotiation', 'Brand site refresh', 'Pinecrest Software', 30000, '2026-11-13'),
    D('negotiation', 'Analytics retainer', 'Northgate Hotels', 48000, '2026-11-27'),
    D('negotiation', 'IT support retainer', 'Coldwater Logistics', 72000, '2026-12-12'),
    D('negotiation', 'ERP upgrade', 'Tallis Manufacturing', 118000, '2026-12-19'),
    D('negotiation', 'Risk model review', 'Fernhill Bank', 96000, '2026-12-31'),

    D('won', 'Cloud migration phase 1', 'Westbrook Clinics', 74000, '2026-12-02'),
    D('won', 'Payments integration', 'Larkspur Retail', 65000, '2026-11-25'),
    D('won', 'Volunteer app', 'Riverside Food Bank', 19500, '2026-11-18'),
    D('won', 'Cyber awareness training', 'Oakridge Credit Union', 28000, '2026-11-10'),
    D('won', 'Reporting retainer', 'Harbor Health', 72500, '2026-11-02'),

    D('lost', 'Mobile app MVP', 'Pinecrest Software', 88000, '2026-11-30'),
    D('lost', 'Kiosk software', 'Northgate Hotels', 26000, '2026-11-16'),
    D('lost', 'HR system selection', 'Tallis Manufacturing', 41000, '2026-11-09'),
    D('lost', 'Intranet redesign', 'Brightmoor Energy', 35000, '2026-10-20'),
  ];

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const REVENUE_WON = [62000, 48000, 95000, 81000, 120000, 104000, 138000, 96000, 162000, 148000, 185000, 74000];
  const DEALS_WON = [2, 1, 3, 2, 3, 2, 3, 2, 4, 3, 4, 1];
  const WON_12M = 30, LOST_12M = 15;

  // Value of deals whose furthest stage is this one or later (open deals and deals closed in the last 12 months).
  const FUNNEL = [
    { key: 'new', value: 3845500, count: 70 },
    { key: 'qualified', value: 3265500, count: 60 },
    { key: 'proposal', value: 2585000, count: 49 },
    { key: 'negotiation', value: 1841000, count: 38 },
    { key: 'won', value: 1313000, count: 30 },
  ];

  const F = (text, record, kind, due) => ({ text, record, kind, due });
  const FOLLOW_UPS = {
    overdue: [
      F('Send the revised proposal', 'Data platform migration', 'deal', '2026-11-26'),
      F('Call back about the budget', 'Priya Natarajan', 'contact', '2026-11-28'),
      F('Check the contract redlines', 'IT support retainer', 'deal', '2026-11-30'),
      F('Share the case study', 'Marcus Bell', 'contact', '2026-12-01'),
      F('Book the discovery workshop', 'Cloud cost review', 'deal', '2026-12-02'),
    ],
    comingUp: [
      F('Follow up on the statement of work', 'Website rebuild', 'deal', '2026-12-03'),
      F('Demo the reporting pack', 'Analytics retainer', 'deal', '2026-12-04'),
      F('Intro call with the new IT lead', 'Dana Reyes', 'contact', '2026-12-07'),
      F('Confirm the start date', 'ERP upgrade', 'deal', '2026-12-08'),
      F('Send pricing options', 'Security review', 'deal', '2026-12-09'),
      F('Quarterly check-in', 'Lena Fischer', 'contact', '2026-12-10'),
    ],
  };

  const A = (kind, text, record, when, to) => ({ kind, text, record, when, to });
  const ACTIVITY = [
    A('stage', 'Moved from Proposal to Negotiation', 'IT support retainer', 'Today, 11:40 AM', 'negotiation'),
    A('call', 'Talked through the phase two scope with Dana', 'Website rebuild', 'Today, 9:15 AM'),
    A('stage', 'Moved from Negotiation to Won', 'Cloud migration phase 1', 'Yesterday, 4:05 PM', 'won'),
    A('customer', 'Became a customer when Cloud migration phase 1 was won', 'Omar Haddad', 'Yesterday, 4:05 PM'),
    A('email', 'Sent the updated rate card', 'Priya Natarajan', 'Yesterday, 2:30 PM'),
    A('note', 'Budget approved for Q1, waiting on procurement', 'ERP upgrade', 'Dec 1, 3:10 PM'),
    A('stage', 'Moved from Qualified to Proposal', 'Security review', 'Dec 1, 10:20 AM', 'proposal'),
    A('stage', 'Moved from Proposal to Lost', 'Mobile app MVP', 'Nov 30, 5:45 PM', 'lost'),
    A('call', 'Left a voicemail about the kickoff date', 'Marcus Bell', 'Nov 30, 11:05 AM'),
    A('note', 'Wants a fixed-price option for phase one', 'Data platform migration', 'Nov 29, 1:30 PM'),
  ];

  // Formatting
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const moneyShort = n =>
    n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'k' : '$' + n;
  const parts = iso => iso.split('-').map(Number);
  const date = iso => { const [y, m, d] = parts(iso); return `${MONTHS[m - 1]} ${d}, ${y}`; };
  const dateShort = iso => { const [, m, d] = parts(iso); return `${MONTHS[m - 1]} ${d}`; };
  const daysFromToday = iso => Math.round((new Date(iso + 'T12:00') - new Date(TODAY + 'T12:00')) / 864e5);
  const dueLabel = iso => {
    const n = daysFromToday(iso);
    return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dateShort(iso);
  };
  const overdueLabel = iso => { const n = -daysFromToday(iso); return n === 1 ? '1 day overdue' : `${n} days overdue`; };

  // Deals on the board
  const isLate = d => stage(d.stage).open && d.close < TODAY;
  const column = key => DEALS.filter(d => d.stage === key && (stage(key).open || d.close >= WINDOW_START));
  const totals = list => ({
    count: list.length,
    value: list.reduce((a, d) => a + d.value, 0),
    expected: list.reduce((a, d) => a + (d.value * stage(d.stage).prob) / 100, 0),
  });
  const open = totals(DEALS.filter(d => stage(d.stage).open));

  // Icons (Lucide paths)
  const ICONS = {
    layout: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    briefcase: '<rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    kanban: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    stage: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    customer: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
  };
  const icon = (name, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const NAV = [
    { key: 'dashboard', label: 'Dashboard', icon: 'layout' },
    { key: 'organizations', label: 'Organizations', icon: 'building' },
    { key: 'contacts', label: 'Contacts', icon: 'users' },
    { key: 'deals', label: 'Deals', icon: 'briefcase' },
    { key: 'pipeline', label: 'Pipeline', icon: 'kanban' },
  ];

  // Icon chip colors for timeline entries: [background, icon color]
  const chip = a =>
    a.kind === 'stage' ? [stage(a.to).tint, stage(a.to).ink]
      : a.kind === 'customer' ? ['#DCF9F2', '#037A5C']
        : ['#EEF2F3', '#073B4C'];

  // Charts. Every chart is drawn at the pixel width of its container, so text never scales.
  const SANS = "'Instrument Sans', sans-serif", MONO = "'JetBrains Mono', monospace";
  const txt = (x, y, s, o) =>
    `<text x="${x}" y="${y}" font-family="${o.mono ? MONO : SANS}" font-size="${o.size || 12}" font-weight="${o.weight || 400}" fill="${o.fill}" text-anchor="${o.anchor || 'start'}">${s}</text>`;
  const ticks = (max, step) => { const t = []; for (let v = 0; v <= max; v += step) t.push(v); return t; };
  const roundTop = (x, y, w, base) => {
    const r = Math.min(4, base - y);
    return `M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${base} Z`;
  };

  // o: w, h, values, labels, color, ink, text, grid, surface, max, step, tickFmt, notes [{i, value, note, side}]
  function lineChart(o) {
    const padL = 52, padR = o.padR ?? 80, padT = o.padT ?? 44, padB = 30, n = o.values.length;
    const pw = o.w - padL - padR, ph = o.h - padT - padB;
    const X = i => padL + (i * pw) / (n - 1), Y = v => padT + ph * (1 - v / o.max);
    let s = `<svg width="${o.w}" height="${o.h}" viewBox="0 0 ${o.w} ${o.h}" role="img" aria-label="${o.label}">`;
    for (const t of ticks(o.max, o.step)) {
      s += `<line x1="${padL}" x2="${o.w - padR + 8}" y1="${Y(t)}" y2="${Y(t)}" stroke="${o.grid}" stroke-width="1"/>`;
      s += txt(padL - 12, Y(t) + 4, o.tickFmt(t), { mono: true, size: 11, fill: o.text, anchor: 'end' });
    }
    o.labels.forEach((l, i) => (s += txt(X(i), o.h - 8, l, { size: 12, fill: o.text, anchor: 'middle' })));
    const pts = o.values.map((v, i) => [X(i).toFixed(1), Y(v).toFixed(1)]);
    const path = pts.map(p => p.join(',')).join(' L');
    s += `<path d="M${path} L${X(n - 1)},${Y(0)} L${X(0)},${Y(0)} Z" fill="${o.color}" fill-opacity="${o.area ?? 0.1}"/>`;
    s += `<path d="M${path}" fill="none" stroke="${o.color}" stroke-width="${o.stroke ?? 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    for (const a of o.notes || []) {
      const x = +pts[a.i][0], y = +pts[a.i][1];
      s += `<circle cx="${x}" cy="${y}" r="4.5" fill="${o.color}" stroke="${o.surface}" stroke-width="2"/>`;
      if (a.side === 'right') {
        s += txt(x + 12, y - 1, a.value, { mono: true, size: 13, weight: 600, fill: o.ink });
        s += txt(x + 12, y + 15, a.note, { size: 12, fill: o.text });
      } else {
        s += txt(x, y - 28, a.value, { mono: true, size: 13, weight: 600, fill: o.ink, anchor: 'middle' });
        s += txt(x, y - 13, a.note, { size: 12, fill: o.text, anchor: 'middle' });
      }
    }
    pts.forEach(([x, y], i) => {
      s += `<circle cx="${x}" cy="${y}" r="12" fill="transparent"><title>${o.labels[i]} 2026: ${money(o.values[i])} won</title></circle>`;
    });
    return s + '</svg>';
  }

  // o: w, h, values, labels, color, ink, text, grid, max, step, notes {index: text}, partial (index drawn lighter)
  function barChart(o) {
    const padL = 40, padR = 8, padT = 36, padB = 30, n = o.values.length;
    const pw = o.w - padL - padR, ph = o.h - padT - padB, slot = pw / n, bw = Math.min(o.barW || 22, slot * 0.6);
    const Y = v => padT + ph * (1 - v / o.max), base = Y(0);
    let s = `<svg width="${o.w}" height="${o.h}" viewBox="0 0 ${o.w} ${o.h}" role="img" aria-label="${o.label}">`;
    for (const t of ticks(o.max, o.step)) {
      s += `<line x1="${padL}" x2="${o.w - padR}" y1="${Y(t)}" y2="${Y(t)}" stroke="${o.grid}" stroke-width="1"/>`;
      s += txt(padL - 12, Y(t) + 4, String(t), { mono: true, size: 11, fill: o.text, anchor: 'end' });
    }
    o.values.forEach((v, i) => {
      const x = padL + i * slot + (slot - bw) / 2, y = Y(v);
      const op = o.partial === i ? 0.5 : 1;
      s += `<path d="${roundTop(x, y, bw, base)}" fill="${o.color}" fill-opacity="${op}"><title>${o.labels[i]} 2026: ${v} won</title></path>`;
      s += txt(x + bw / 2, o.h - 8, o.short ? o.labels[i][0] : o.labels[i], { size: 12, fill: o.text, anchor: 'middle' });
      if (o.notes && o.notes[i]) s += txt(x + bw / 2, y - 9, o.notes[i], { mono: true, size: 12, weight: 600, fill: o.ink, anchor: 'middle' });
    });
    return s + '</svg>';
  }

  const pct = i => Math.round((FUNNEL[i].value / FUNNEL[i - 1].value) * 100) + '%';

  // Horizontal bars, one row per stage (HTML; styled by the page's .fb classes)
  function funnelBars() {
    const top = FUNNEL[0].value;
    return FUNNEL.map((f, i) => {
      const st = stage(f.key);
      return `<div class="fb-row" title="${st.name}: ${money(f.value)} in ${f.count} deals">
        <div class="fb-name"><span>${st.name}</span><small>${f.count} deals</small></div>
        <div class="fb-track"><i style="width:calc((100% - 112px) * ${(f.value / top).toFixed(4)});background:${st.color}"></i>
        <b>${moneyShort(f.value)}</b>${i ? `<small>${pct(i)}</small>` : ''}</div></div>`;
    }).join('');
  }

  // Columns that step down from New to Won. o: w, h, ink, text, grid
  function funnelColumns(o) {
    const n = FUNNEL.length, padT = 34, padB = 48, slot = o.w / n, bw = o.barW || 24, base = o.h - padB;
    const ph = base - padT, top = FUNNEL[0].value;
    let s = `<svg width="${o.w}" height="${o.h}" viewBox="0 0 ${o.w} ${o.h}" role="img" aria-label="Value reaching each stage">`;
    s += `<line x1="0" x2="${o.w}" y1="${base}" y2="${base}" stroke="${o.grid}" stroke-width="1"/>`;
    FUNNEL.forEach((f, i) => {
      const st = stage(f.key), cx = slot * i + slot / 2, y = base - (ph * f.value) / top;
      s += `<path d="${roundTop(cx - bw / 2, y, bw, base)}" fill="${st.color}"><title>${st.name}: ${money(f.value)} in ${f.count} deals</title></path>`;
      s += txt(cx, y - 10, moneyShort(f.value), { mono: true, size: 13, weight: 600, fill: o.ink, anchor: 'middle' });
      s += txt(cx, base + 21, st.name, { size: 13, weight: 600, fill: o.ink, anchor: 'middle' });
      s += txt(cx, base + 38, `${f.count} deals`, { size: 12, fill: o.text, anchor: 'middle' });
      if (i) s += txt(cx - slot / 2, base - 12, pct(i), { mono: true, size: 12, fill: o.text, anchor: 'middle' });
    });
    return s + '</svg>';
  }

  // A tapering funnel with labels to its right. o: w, maxW, ink, text, compact (two-line labels for narrow panels)
  function funnelTaper(o) {
    if (o.compact) return funnelTaperCompact(o);
    const n = FUNNEL.length, sh = 36, gap = 3, mw = o.maxW || 220, cx = mw / 2, top = FUNNEL[0].value, lx = mw + 28;
    const h = n * (sh + gap) - gap;
    let s = `<svg width="${o.w}" height="${h}" viewBox="0 0 ${o.w} ${h}" role="img" aria-label="Value reaching each stage">`;
    FUNNEL.forEach((f, i) => {
      const st = stage(f.key), y = i * (sh + gap);
      const t = (mw * f.value) / top, b = i < n - 1 ? (mw * FUNNEL[i + 1].value) / top : t;
      s += `<polygon points="${cx - t / 2},${y} ${cx + t / 2},${y} ${cx + b / 2},${y + sh} ${cx - b / 2},${y + sh}" fill="${st.color}"><title>${st.name}: ${money(f.value)} in ${f.count} deals</title></polygon>`;
      const ty = y + sh / 2 + 5;
      s += txt(lx, ty, st.name, { size: 13, weight: 600, fill: o.ink });
      s += txt(lx + 104, ty, moneyShort(f.value), { mono: true, size: 13, weight: 600, fill: o.ink });
      s += txt(lx + 178, ty, `${f.count} deals`, { size: 12, fill: o.text });
      if (i) s += txt(o.w, ty, pct(i), { mono: true, size: 12, fill: o.text, anchor: 'end' });
    });
    return s + '</svg>';
  }

  function funnelTaperCompact(o) {
    const n = FUNNEL.length, sh = 42, gap = 3, mw = o.maxW || 150, cx = mw / 2, top = FUNNEL[0].value, lx = mw + 20;
    const h = n * (sh + gap) - gap;
    let s = `<svg width="${o.w}" height="${h}" viewBox="0 0 ${o.w} ${h}" role="img" aria-label="Value reaching each stage">`;
    FUNNEL.forEach((f, i) => {
      const st = stage(f.key), y = i * (sh + gap);
      const t = (mw * f.value) / top, b = i < n - 1 ? (mw * FUNNEL[i + 1].value) / top : t;
      s += `<polygon points="${cx - t / 2},${y} ${cx + t / 2},${y} ${cx + b / 2},${y + sh} ${cx - b / 2},${y + sh}" fill="${st.color}"><title>${st.name}: ${money(f.value)} in ${f.count} deals</title></polygon>`;
      s += txt(lx, y + 17, st.name, { size: 13, weight: 600, fill: o.ink });
      if (i) s += txt(o.w, y + 17, pct(i), { mono: true, size: 12, fill: o.text, anchor: 'end' });
      s += txt(lx, y + 35, moneyShort(f.value), { mono: true, size: 13, weight: 600, fill: o.ink });
      s += txt(lx + 62, y + 35, `${f.count} deals`, { size: 12, fill: o.text });
    });
    return s + '</svg>';
  }

  // Draw into an element once fonts are ready, at its real width.
  const mount = (sel, draw) => {
    const el = document.querySelector(sel);
    el.innerHTML = draw(el.clientWidth);
  };
  const ready = fn => document.fonts.ready.then(fn);

  window.Kit = {
    TODAY, STAGES, stage, DEALS, MONTHS, REVENUE_WON, DEALS_WON, WON_12M, LOST_12M, FUNNEL, FOLLOW_UPS, ACTIVITY,
    money, moneyShort, date, dateShort, dueLabel, overdueLabel, isLate, column, totals, open,
    icon, NAV, chip, lineChart, barChart, funnelBars, funnelColumns, funnelTaper, mount, ready,
  };
})();
