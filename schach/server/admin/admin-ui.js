(() => {
  'use strict';

  const basePath = String(document.body.dataset.basePath || '').replace(/\/+$/, '');
  const api = (path) => `${basePath}/api${path}`;

  const loginView = document.getElementById('login-view');
  const dashboardView = document.getElementById('dashboard-view');
  const loginForm = document.getElementById('login-form');
  const tokenInput = document.getElementById('token-input');
  const loginBtn = document.getElementById('login-btn');
  const loginError = document.getElementById('login-error');
  const refreshBtn = document.getElementById('refresh-btn');
  const logoutBtn = document.getElementById('logout-btn');
  const statusBanner = document.getElementById('status-banner');
  const livePill = document.getElementById('live-pill');

  const kpiGrid = document.getElementById('kpi-grid');
  const roomsCount = document.getElementById('rooms-count');
  const roomsBody = document.getElementById('rooms-body');
  const reportsCount = document.getElementById('reports-count');
  const reportsBody = document.getElementById('reports-body');
  const flagsCount = document.getElementById('flags-count');
  const flagsBody = document.getElementById('flags-body');
  const usersBody = document.getElementById('users-body');
  const userSearch = document.getElementById('user-search');
  const userSearchBtn = document.getElementById('user-search-btn');
  const ipPolicyPill = document.getElementById('ip-policy-pill');
  const ipBanForm = document.getElementById('ip-ban-form');
  const ipBanAddress = document.getElementById('ip-ban-address');
  const ipBanReason = document.getElementById('ip-ban-reason');
  const ipBanDuration = document.getElementById('ip-ban-duration');
  const ipBansBody = document.getElementById('ipbans-body');
  const auditCount = document.getElementById('audit-count');
  const auditBody = document.getElementById('audit-body');

  const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
  const tabPanels = {
    overview: document.getElementById('tab-overview'),
    fairplay: document.getElementById('tab-fairplay'),
    users: document.getElementById('tab-users'),
    ipbans: document.getElementById('tab-ipbans'),
    audit: document.getElementById('tab-audit')
  };

  let activeTab = 'overview';
  let currentRole = null;
  let statusTimer = null;

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') node.textContent = String(v ?? '');
      else if (k === 'className') node.className = v;
      else if (k === 'onClick') node.addEventListener('click', v);
      else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    for (const child of children) {
      if (child === null || child === undefined) continue;
      if (typeof child === 'string' || typeof child === 'number') {
        node.appendChild(document.createTextNode(String(child)));
      } else {
        node.appendChild(child);
      }
    }
    return node;
  };

  const showBanner = (text, isError = false) => {
    statusBanner.textContent = text;
    statusBanner.classList.remove('is-hidden');
    statusBanner.classList.toggle('is-error', isError);
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusBanner.classList.add('is-hidden');
    }, 4500);
  };

  const formatTime = (iso) => {
    if (!iso) return '–';
    const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('de-AT', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatUptime = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
  };

  const setAuthenticated = (isAuth) => {
    loginView.classList.toggle('is-hidden', isAuth);
    dashboardView.classList.toggle('is-hidden', !isAuth);
    if (!isAuth) {
      tokenInput.value = '';
    }
  };

  const fetchJson = async (path, options = {}) => {
    const response = await fetch(api(path), {
      credentials: 'same-origin',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      },
      ...options
    });
    if (response.status === 401 && path !== '/login' && path !== '/me') {
      setAuthenticated(false);
      throw new Error('Admin-Sitzung abgelaufen. Bitte neu anmelden.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Fehler (${response.status})`);
    }
    return data;
  };

  const setEmptyRow = (tbody, colSpan, message) => {
    tbody.replaceChildren(
      el('tr', {}, [
        el('td', { colSpan: String(colSpan), className: 'empty-cell', text: message })
      ])
    );
  };

  const renderOverview = (data) => {
    const stats = data.stats || {};
    const live = data.live || {};
    const cards = [
      ['Online-Sockets', live.onlineSockets ?? 0],
      ['Aktive Partien', live.activeRooms ?? 0],
      ['Warteschlange', live.queuedPlayers ?? 0],
      ['Accounts', stats.totalUsers ?? 0],
      ['Gesperrt / Eingeschränkt', `${stats.bannedUsers ?? 0} / ${stats.restrictedUsers ?? 0}`],
      ['Aktive IP-Bans', stats.activeIpBans ?? 0],
      ['Offene Meldungen', stats.openReports ?? 0],
      ['Anti-Cheat-Flags', stats.totalFlags ?? 0],
      ['Uptime', formatUptime(live.uptimeSec)]
    ];
    kpiGrid.replaceChildren(
      ...cards.map(([label, val]) =>
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: label }),
          el('div', { className: 'kpi-value', text: String(val) })
        ])
      )
    );

    const rooms = Array.isArray(data.rooms) ? data.rooms : [];
    roomsCount.textContent = `${rooms.length} ${rooms.length === 1 ? 'Raum' : 'Räume'}`;
    if (rooms.length === 0) {
      setEmptyRow(roomsBody, 8, 'Keine laufenden oder wartenden Räume.');
      return;
    }
    roomsBody.replaceChildren(
      ...rooms.map((r) => {
        const statusCls = r.status === 'active' ? 'pill-ok' : r.status === 'waiting' ? 'pill-warn' : 'pill-muted';
        const fmtPlayer = (p) => {
          if (!p) return '–';
          const tabs = p.tabSwitches > 0 ? ` (${p.tabSwitches} Tabs)` : '';
          return `${p.name}${p.connected ? '' : ' [offline]'}${tabs}`;
        };
        const actions = r.status !== 'finished'
          ? el('button', {
              type: 'button',
              className: 'btn btn-sm btn-danger-outline',
              text: 'Abbrechen',
              onClick: async () => {
                if (!window.confirm(`Raum ${r.id} wirklich abbrechen?`)) return;
                try {
                  await fetchJson(`/rooms/${encodeURIComponent(r.id)}/abort`, { method: 'POST' });
                  showBanner(`Raum ${r.id} wurde abgebrochen.`);
                  await loadOverview();
                } catch (err) {
                  showBanner(err.message, true);
                }
              }
            })
          : el('span', { className: 'muted', text: 'Beendet' });

        return el('tr', {}, [
          el('td', { text: r.id }),
          el('td', {}, [el('span', { className: `pill ${statusCls}`, text: r.status })]),
          el('td', { text: `${r.timeControl} (${r.category})` }),
          el('td', { text: fmtPlayer(r.white) }),
          el('td', { text: fmtPlayer(r.black) }),
          el('td', { text: String(r.movesCount ?? 0) }),
          el('td', { text: String(r.spectators ?? 0) }),
          el('td', {}, [actions])
        ]);
      })
    );
  };

  const renderFairPlay = (data) => {
    const reports = Array.isArray(data.reports) ? data.reports : [];
    const flags = Array.isArray(data.flags) ? data.flags : [];

    reportsCount.textContent = `${reports.length} ${reports.length === 1 ? 'Meldung' : 'Meldungen'}`;
    if (reports.length === 0) {
      setEmptyRow(reportsBody, 7, 'Keine Spieler-Meldungen vorhanden.');
    } else {
      reportsBody.replaceChildren(
        ...reports.map((rep) => {
          const pillCls = rep.status === 'open' ? 'pill-warn' : rep.status === 'reviewed' ? 'pill-ok' : 'pill-muted';
          const btns = [];
          if (rep.status !== 'reviewed') {
            btns.push(
              el('button', {
                type: 'button',
                className: 'btn btn-sm btn-ghost',
                text: 'Geprüft',
                onClick: () => updateReportStatus(rep.id, 'reviewed')
              })
            );
          }
          if (rep.status !== 'dismissed') {
            btns.push(
              el('button', {
                type: 'button',
                className: 'btn btn-sm btn-ghost',
                text: 'Verwerfen',
                onClick: () => updateReportStatus(rep.id, 'dismissed')
              })
            );
          }
          if (rep.reportedUserId && !rep.reportedBanned) {
            btns.push(
              el('button', {
                type: 'button',
                className: 'btn btn-sm btn-danger',
                text: 'Spieler sperren',
                onClick: () => banUser(rep.reportedUserId, rep.reportedName || `ID ${rep.reportedUserId}`, true)
              })
            );
          }

          return el('tr', {}, [
            el('td', { text: formatTime(rep.createdAt) }),
            el('td', { text: rep.gameId }),
            el('td', { text: rep.reporterName }),
            el('td', { text: rep.reportedName || '–' }),
            el('td', {}, [
              el('strong', { text: rep.reason }),
              rep.details ? el('div', { className: 'muted', text: rep.details }) : null
            ]),
            el('td', {}, [el('span', { className: `pill ${pillCls}`, text: rep.status })]),
            el('td', {}, [el('div', { className: 'actions-row' }, btns)])
          ]);
        })
      );
    }

    flagsCount.textContent = `${flags.length} ${flags.length === 1 ? 'Flag' : 'Flags'}`;
    if (flags.length === 0) {
      setEmptyRow(flagsBody, 7, 'Keine automatischen Anti-Cheat-Flags.');
    } else {
      flagsBody.replaceChildren(
        ...flags.map((f) => {
          const scoreCls = f.score >= 85 ? 'pill-danger' : 'pill-warn';
          const statusText = f.userBanned ? 'Gesperrt' : f.userRestricted ? 'Eingeschränkt' : `${f.userWarnings} Warn.`;
          const statusCls = f.userBanned ? 'pill-danger' : f.userRestricted ? 'pill-warn' : 'pill-ok';
          const actions = [
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-warn',
              text: f.userRestricted ? 'Freigeben' : 'Einschränken',
              onClick: () => restrictUser(f.userId, f.username, !f.userRestricted)
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-danger',
              text: f.userBanned ? 'Entsperren' : 'Sperren',
              onClick: () => banUser(f.userId, f.username, !f.userBanned)
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-ghost',
              text: 'Flags löschen',
              onClick: () => clearFlags(f.userId, f.username)
            })
          ];
          return el('tr', {}, [
            el('td', { text: formatTime(f.createdAt) }),
            el('td', { text: f.username }),
            el('td', { text: f.gameId }),
            el('td', {}, [el('span', { className: `pill ${scoreCls}`, text: String(f.score) })]),
            el('td', {}, [
              el('div', { text: (f.reasons || []).join(', ') || '–' }),
              f.stats && Object.keys(f.stats).length > 0
                ? el('div', { className: 'muted', text: JSON.stringify(f.stats) })
                : null
            ]),
            el('td', {}, [el('span', { className: `pill ${statusCls}`, text: statusText })]),
            el('td', {}, [el('div', { className: 'actions-row' }, actions)])
          ]);
        })
      );
    }
  };

  const renderUsers = (data) => {
    const users = Array.isArray(data.items) ? data.items : [];
    if (users.length === 0) {
      setEmptyRow(usersBody, 7, 'Keine Benutzer gefunden.');
      return;
    }
    usersBody.replaceChildren(
      ...users.map((u) => {
        const statusCls = u.banned ? 'pill-danger' : u.fairplayRestricted ? 'pill-warn' : 'pill-ok';
        const statusText = u.banned
          ? 'Gesperrt'
          : u.fairplayRestricted
            ? 'Eingeschränkt'
            : 'OK';
        const ipText = u.lastIp || u.registeredIp || '–';
        const regHint = u.registeredIp && u.lastIp && u.registeredIp !== u.lastIp
          ? `Reg: ${u.registeredIp}`
          : '';

        const actions = [];
        if (currentRole === 'owner') {
          actions.push(
            el('button', {
              type: 'button',
              className: u.isAdmin ? 'btn btn-sm btn-ghost' : 'btn btn-sm btn-primary',
              text: u.isAdmin ? 'Admin entziehen' : 'Admin geben',
              onClick: () => toggleAdmin(u.id, u.username, !u.isAdmin)
            })
          );
        }
        if (u.isAdmin) {
          actions.push(el('span', { className: 'pill pill-admin', text: 'Geschützt' }));
        } else {
          actions.push(
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-warn',
              text: u.fairplayRestricted ? 'Freigeben' : 'Einschränken',
              onClick: () => restrictUser(u.id, u.username, !u.fairplayRestricted)
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-danger',
              text: u.banned ? 'Entsperren' : 'Sperren',
              onClick: () => banUser(u.id, u.username, !u.banned)
            }),
            !u.banned && (u.lastIp || u.registeredIp)
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-sm btn-danger-outline',
                  text: 'IP bannen',
                  onClick: () => banUser(u.id, u.username, true, true)
                })
              : null,
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-ghost',
              text: 'Kick',
              onClick: () => kickUser(u.id, u.username)
            }),
            u.flagCount > 0 || u.fairplayWarnings > 0
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-sm btn-ghost',
                  text: 'Flags löschen',
                  onClick: () => clearFlags(u.id, u.username)
                })
              : null,
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-danger-outline',
              text: 'Löschen',
              onClick: () => deleteUser(u.id, u.username)
            })
          );
        }

        return el('tr', {}, [
          el('td', {}, [
            el('div', {}, [
              el('strong', { text: u.username }),
              u.isAdmin ? el('span', { className: 'pill pill-admin', text: 'ADMIN' }) : null
            ]),
            el('div', { className: 'muted', text: `ID ${u.id} · seit ${formatTime(u.createdAt)}` })
          ]),
          el('td', { text: `${u.eloBullet} / ${u.eloBlitz} / ${u.eloRapid}` }),
          el('td', { text: `${u.gamesPlayed} (${u.wins}S/${u.draws}U/${u.losses}N)` }),
          el('td', {}, [
            el('div', { text: ipText }),
            regHint ? el('div', { className: 'muted', text: regHint }) : null
          ]),
          el('td', { text: `${u.fairplayWarnings} Warn. · ${u.flagCount} Flags` }),
          el('td', {}, [
            el('span', { className: `pill ${statusCls}`, text: statusText }),
            u.banned && u.banReason ? el('div', { className: 'muted', text: u.banReason }) : null
          ]),
          el('td', {}, [el('div', { className: 'actions-row' }, actions)])
        ]);
      })
    );
  };

  const renderIpBans = (data) => {
    const maxAcc = Number(data.maxAccountsPerIp ?? 1);
    if (ipPolicyPill) {
      ipPolicyPill.textContent = maxAcc > 0
        ? `Max. ${maxAcc} ${maxAcc === 1 ? 'Account' : 'Accounts'} pro IP`
        : 'Kein IP-Account-Limit';
      ipPolicyPill.className = maxAcc > 0 ? 'pill pill-ok' : 'pill pill-muted';
    }
    const items = Array.isArray(data.items) ? data.items : [];
    if (items.length === 0) {
      setEmptyRow(ipBansBody, 5, 'Keine aktiven IP-Bans.');
      return;
    }
    ipBansBody.replaceChildren(
      ...items.map((item) =>
        el('tr', {}, [
          el('td', {}, [el('strong', { text: item.ip })]),
          el('td', { text: item.reason || '–' }),
          el('td', { text: item.expiresAt ? formatTime(new Date(item.expiresAt).toISOString()) : 'Permanent' }),
          el('td', { text: formatTime(item.createdAt) }),
          el('td', {}, [
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-ghost',
              text: 'Entbannen',
              onClick: () => removeIpBan(item.id, item.ip)
            })
          ])
        ])
      )
    );
  };

  const renderAudit = (data) => {
    const items = Array.isArray(data.items) ? data.items : [];
    auditCount.textContent = `${items.length} ${items.length === 1 ? 'Eintrag' : 'Einträge'}`;
    if (items.length === 0) {
      setEmptyRow(auditBody, 5, 'Noch keine Audit-Einträge.');
      return;
    }
    auditBody.replaceChildren(
      ...items.map((item) =>
        el('tr', {}, [
          el('td', { text: formatTime(item.createdAt) }),
          el('td', { text: item.action }),
          el('td', { text: item.target || '–' }),
          el('td', { text: item.details || '–' }),
          el('td', { text: item.adminIp || '–' })
        ])
      )
    );
  };

  const loadOverview = async () => {
    const data = await fetchJson('/overview');
    renderOverview(data);
  };

  const loadFairPlay = async () => {
    const data = await fetchJson('/fairplay');
    renderFairPlay(data);
  };

  const loadUsers = async () => {
    const q = encodeURIComponent(userSearch.value.trim());
    const data = await fetchJson(`/users${q ? `?q=${q}` : ''}`);
    renderUsers(data);
  };

  const loadIpBans = async () => {
    const data = await fetchJson('/ip-bans');
    renderIpBans(data);
  };

  const loadAudit = async () => {
    const data = await fetchJson('/audit');
    renderAudit(data);
  };

  const refreshActiveTab = async () => {
    try {
      livePill.textContent = 'Lädt…';
      livePill.className = 'pill pill-warn';
      if (activeTab === 'overview') await loadOverview();
      else if (activeTab === 'fairplay') await loadFairPlay();
      else if (activeTab === 'users') await loadUsers();
      else if (activeTab === 'ipbans') await loadIpBans();
      else if (activeTab === 'audit') await loadAudit();
      livePill.textContent = 'Verbunden';
      livePill.className = 'pill pill-ok';
    } catch (err) {
      livePill.textContent = 'Fehler';
      livePill.className = 'pill pill-danger';
      showBanner(err.message, true);
    }
  };

  const restrictUser = async (userId, username, restricted) => {
    try {
      await fetchJson(`/users/${userId}/restrict`, {
        method: 'POST',
        body: JSON.stringify({ restricted })
      });
      showBanner(`${username}: ${restricted ? 'eingeschränkt' : 'wieder freigegeben'}.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const banUser = async (userId, username, banned, banIp = false) => {
    let reason = '';
    if (banned) {
      const promptText = banIp
        ? `Konto "${username}" UND zugehörige IP sperren — Grund (optional):`
        : `Sperrgrund für "${username}" (optional):`;
      const input = window.prompt(promptText, 'Fair-Play-Verstoß');
      if (input === null) return;
      reason = input.trim();
    }
    try {
      const res = await fetchJson(`/users/${userId}/ban`, {
        method: 'POST',
        body: JSON.stringify({ banned, reason, banIp })
      });
      const ipNote = res.bannedIp ? ` (+ IP ${res.bannedIp.ip} gesperrt)` : '';
      showBanner(`${username}: ${banned ? 'gesperrt' : 'entsperrt'}${ipNote}.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const removeIpBan = async (id, ip) => {
    if (!window.confirm(`IP-Ban für ${ip} wirklich aufheben?`)) return;
    try {
      await fetchJson(`/ip-bans/${id}`, { method: 'DELETE' });
      showBanner(`IP ${ip} wurde entbannt.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const clearFlags = async (userId, username) => {
    if (!window.confirm(`Alle Fair-Play-Flags & Sperren für "${username}" zurücksetzen?`)) return;
    try {
      await fetchJson(`/users/${userId}/clear-flags`, { method: 'POST' });
      showBanner(`${username}: Flags zurückgesetzt.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const kickUser = async (userId, username) => {
    try {
      const res = await fetchJson(`/users/${userId}/kick`, { method: 'POST' });
      showBanner(`${username}: abgemeldet (${res.revoked} Sitzung(en), ${res.disconnected} Socket(s)).`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const deleteUser = async (userId, username) => {
    if (!window.confirm(`Benutzer "${username}" unwiderruflich löschen?`)) return;
    try {
      await fetchJson(`/users/${userId}`, { method: 'DELETE' });
      showBanner(`${username}: gelöscht.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const updateReportStatus = async (reportId, status) => {
    try {
      await fetchJson(`/reports/${reportId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status })
      });
      showBanner(`Meldung #${reportId} auf "${status}" gesetzt.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const toggleAdmin = async (userId, username, isAdmin) => {
    const msg = isAdmin
      ? `"${username}" Admin-Rechte geben? (Immunität gegen Ban/Kick/Löschen + Zugriff auf Moderation)`
      : `"${username}" die Admin-Rechte wieder entziehen?`;
    if (!window.confirm(msg)) return;
    try {
      await fetchJson(`/users/${userId}/admin`, {
        method: 'POST',
        body: JSON.stringify({ isAdmin })
      });
      showBanner(`${username}: ${isAdmin ? 'Admin-Rechte erteilt' : 'Admin-Rechte entzogen'}.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  if (ipBanForm) {
    ipBanForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const ip = ipBanAddress.value.trim();
      const reason = ipBanReason.value.trim();
      const durationHours = ipBanDuration.value ? Number(ipBanDuration.value) : null;
      if (!ip) {
        showBanner('Bitte eine IP-Adresse eingeben.', true);
        return;
      }
      try {
        const res = await fetchJson('/ip-bans', {
          method: 'POST',
          body: JSON.stringify({ ip, reason, durationHours })
        });
        ipBanAddress.value = '';
        ipBanReason.value = '';
        ipBanDuration.value = '';
        showBanner(`IP ${res.ban.ip} gesperrt (${res.disconnected} Socket(s) getrennt).`);
        await loadIpBans();
      } catch (err) {
        showBanner(err.message, true);
      }
    });
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      if (!target || !tabPanels[target]) return;
      activeTab = target;
      tabButtons.forEach((b) => {
        const isCurrent = b === btn;
        b.classList.toggle('is-active', isCurrent);
        b.setAttribute('aria-selected', String(isCurrent));
      });
      for (const [key, panel] of Object.entries(tabPanels)) {
        panel.classList.toggle('is-hidden', key !== target);
      }
      refreshActiveTab();
    });
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    loginError.textContent = '';
    const token = tokenInput.value.trim();
    if (!token) {
      loginError.textContent = 'Bitte Admin-Token eingeben.';
      return;
    }
    loginBtn.disabled = true;
    try {
      const res = await fetchJson('/login', {
        method: 'POST',
        body: JSON.stringify({ token })
      });
      currentRole = res.role || 'owner';
      setAuthenticated(true);
      await refreshActiveTab();
    } catch (err) {
      loginError.textContent = err.message;
    } finally {
      loginBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', async () => {
    try {
      await fetchJson('/logout', { method: 'POST' });
    } catch {}
    currentRole = null;
    setAuthenticated(false);
  });

  refreshBtn.addEventListener('click', refreshActiveTab);
  userSearchBtn.addEventListener('click', () => refreshActiveTab());
  userSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      refreshActiveTab();
    }
  });

  const bootstrap = async () => {
    try {
      const me = await fetchJson('/me');
      if (me.authenticated) {
        currentRole = me.role || null;
        setAuthenticated(true);
        await refreshActiveTab();
      } else {
        currentRole = null;
        setAuthenticated(false);
      }
    } catch {
      currentRole = null;
      setAuthenticated(false);
    }
  };

  bootstrap();
})();
