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
  const autoRefreshBtn = document.getElementById('auto-refresh-btn');
  const refreshBtn = document.getElementById('refresh-btn');
  const logoutBtn = document.getElementById('logout-btn');
  const statusBanner = document.getElementById('status-banner');
  const livePill = document.getElementById('live-pill');

  const badgeRooms = document.getElementById('badge-rooms');
  const badgeFairplay = document.getElementById('badge-fairplay');

  const kpiGrid = document.getElementById('kpi-grid');
  const roomsCount = document.getElementById('rooms-count');
  const roomsBody = document.getElementById('rooms-body');
  const reportsCount = document.getElementById('reports-count');
  const reportsBody = document.getElementById('reports-body');
  const flagsCount = document.getElementById('flags-count');
  const flagsBody = document.getElementById('flags-body');
  const usersBody = document.getElementById('users-body');
  const userSearch = document.getElementById('user-search');
  const userSort = document.getElementById('user-sort');
  const userFilterChips = document.getElementById('user-filter-chips');
  const userSearchBtn = document.getElementById('user-search-btn');
  const ipPolicyPill = document.getElementById('ip-policy-pill');
  const ipBanForm = document.getElementById('ip-ban-form');
  const ipBanAddress = document.getElementById('ip-ban-address');
  const ipBanReason = document.getElementById('ip-ban-reason');
  const ipBanDuration = document.getElementById('ip-ban-duration');
  const ipBansBody = document.getElementById('ipbans-body');
  const ipWhitelistForm = document.getElementById('ip-whitelist-form');
  const ipWlAddress = document.getElementById('ip-wl-address');
  const ipWlNote = document.getElementById('ip-wl-note');
  const ipWlBody = document.getElementById('ipwl-body');
  const settingsForm = document.getElementById('settings-form');
  const settingAnnouncement = document.getElementById('setting-announcement');
  const settingRegPaused = document.getElementById('setting-reg-paused');
  const settingMaintenance = document.getElementById('setting-maintenance');
  const settingMaxAcc = document.getElementById('setting-max-acc');
  const clearAnnouncementBtn = document.getElementById('clear-announcement-btn');
  const backupDownloadBtn = document.getElementById('backup-download-btn');
  const auditActionFilter = document.getElementById('audit-action-filter');
  const auditSearch = document.getElementById('audit-search');
  const auditFilterBtn = document.getElementById('audit-filter-btn');
  const auditExportBtn = document.getElementById('audit-export-btn');
  const auditCount = document.getElementById('audit-count');
  const auditBody = document.getElementById('audit-body');

  const actionModal = document.getElementById('action-modal');
  const actionModalTitle = document.getElementById('action-modal-title');
  const actionModalForm = document.getElementById('action-modal-form');
  const actionModalClose = document.getElementById('action-modal-close');
  const actionModalCancel = document.getElementById('action-modal-cancel');
  const actionPresetWrap = document.getElementById('action-preset-wrap');
  const actionReasonGroup = document.getElementById('action-reason-group');
  const actionReasonInput = document.getElementById('action-reason-input');
  const actionDurationSelect = document.getElementById('action-duration-select');
  const actionBanIpWrap = document.getElementById('action-ban-ip-wrap');
  const actionBanIpCheckbox = document.getElementById('action-ban-ip-checkbox');
  const actionModalConfirm = document.getElementById('action-modal-confirm');

  const detailModal = document.getElementById('user-detail-modal');
  const detailModalTitle = document.getElementById('detail-modal-title');
  const detailModalClose = document.getElementById('detail-modal-close');
  const detailModalBody = document.getElementById('detail-modal-body');

  const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
  const tabPanels = {
    overview: document.getElementById('tab-overview'),
    fairplay: document.getElementById('tab-fairplay'),
    users: document.getElementById('tab-users'),
    ipbans: document.getElementById('tab-ipbans'),
    settings: document.getElementById('tab-settings'),
    audit: document.getElementById('tab-audit')
  };

  let activeTab = 'overview';
  let activeUserFilter = 'all';
  let currentRole = null;
  let statusTimer = null;
  let autoRefreshTimer = null;
  let lastAuditItems = [];
  let pendingAction = null;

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

  const csvCell = (val) => {
    const raw = String(val ?? '');
    const isNegNum = /^-?\d+(?:\.\d+)?$/.test(raw);
    const needsEsc = !isNegNum && /^(?:[=+\-@\t\r]|[\s\u0000-\u001F]+[=+\-@])/.test(raw);
    const safe = needsEsc ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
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
    const d = new Date(typeof iso === 'number' ? iso : (iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`));
    if (Number.isNaN(d.getTime())) return String(iso);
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

  const updateBadges = (stats, live) => {
    const openReports = Number(stats?.openReports || 0);
    const activeRooms = Number(live?.activeRooms || 0);
    if (badgeRooms) {
      badgeRooms.textContent = String(activeRooms);
      badgeRooms.classList.toggle('is-hidden', activeRooms <= 0);
    }
    if (badgeFairplay) {
      badgeFairplay.textContent = String(openReports);
      badgeFairplay.classList.toggle('is-hidden', openReports <= 0);
    }
  };

  const stopAutoRefresh = () => {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    if (autoRefreshBtn) {
      autoRefreshBtn.setAttribute('aria-pressed', 'false');
      autoRefreshBtn.classList.remove('btn-active-toggle');
      autoRefreshBtn.textContent = 'Auto-Refresh: Aus';
    }
  };

  const setAuthenticated = (isAuth) => {
    loginView.classList.toggle('is-hidden', isAuth);
    dashboardView.classList.toggle('is-hidden', !isAuth);
    if (backupDownloadBtn) {
      backupDownloadBtn.classList.toggle('is-hidden', !isAuth || currentRole !== 'owner');
    }
    if (!isAuth) {
      stopAutoRefresh();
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

  const closeActionModal = () => {
    actionModal.classList.add('is-hidden');
    pendingAction = null;
  };

  const openActionModal = ({ kind, userId, username, defaultBanIp = false }) => {
    pendingAction = { kind, userId, username };
    actionReasonInput.value = '';
    actionDurationSelect.value = kind === 'mute' ? '24' : '';
    actionBanIpCheckbox.checked = Boolean(defaultBanIp);
    if (kind === 'mute') {
      actionModalTitle.textContent = `Chat-Mute: ${username}`;
      actionPresetWrap.classList.add('is-hidden');
      actionReasonGroup.classList.add('is-hidden');
      actionBanIpWrap.classList.add('is-hidden');
      actionModalConfirm.textContent = 'Stummschalten';
      actionModalConfirm.className = 'btn btn-warn';
    } else {
      actionModalTitle.textContent = `Konto sperren: ${username}`;
      actionPresetWrap.classList.remove('is-hidden');
      actionReasonGroup.classList.remove('is-hidden');
      actionBanIpWrap.classList.remove('is-hidden');
      actionModalConfirm.textContent = 'Sperren';
      actionModalConfirm.className = 'btn btn-danger';
    }
    actionModal.classList.remove('is-hidden');
  };

  const showPgnModal = async (gameId) => {
    if (!gameId) return;
    detailModalTitle.textContent = `Partie PGN: ${gameId}`;
    detailModalBody.replaceChildren(el('p', { className: 'muted', text: 'Lädt PGN…' }));
    detailModal.classList.remove('is-hidden');
    try {
      const data = await fetchJson(`/games/${encodeURIComponent(gameId)}`);
      const g = data.game;
      const pgnText = g.pgn || '*';
      detailModalBody.replaceChildren(
        el('div', { className: 'detail-section' }, [
          el('h4', { text: `${g.whiteName} vs ${g.blackName} (${g.result})` }),
          el('p', { className: 'muted', text: `${g.timeControl} · ${g.category} · ${g.movesCount} Züge · ${formatTime(g.createdAt)}` }),
          el('pre', { className: 'pgn-box', text: pgnText }),
          el('div', { className: 'actions-row' }, [
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-primary',
              text: 'PGN kopieren',
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(pgnText);
                  showBanner('PGN kopiert.');
                } catch {
                  showBanner('Kopieren nicht möglich.', true);
                }
              }
            })
          ])
        ])
      );
    } catch (err) {
      detailModalBody.replaceChildren(el('p', { className: 'form-error', text: err.message }));
    }
  };

  const openUserDetail = async (userId) => {
    if (!userId) return;
    detailModalTitle.textContent = 'Spieler-Details …';
    detailModalBody.replaceChildren(el('p', { className: 'muted', text: 'Lädt…' }));
    detailModal.classList.remove('is-hidden');
    try {
      const data = await fetchJson(`/users/${userId}/detail`);
      const u = data.user;
      detailModalTitle.textContent = `Spieler: ${u.username}`;
      const sections = [];

      const infoList = el('ul', { className: 'detail-list' }, [
        el('li', { text: `Online: ${u.online ? 'Ja (verbunden)' : 'Nein'}` }),
        el('li', { text: `Elo: Bullet ${u.eloBullet} · Blitz ${u.eloBlitz} · Rapid ${u.eloRapid}` }),
        el('li', { text: `Bilanz: ${u.gamesPlayed} Partien (${u.wins}S / ${u.draws}U / ${u.losses}N)` }),
        el('li', { text: `Registrierungs-IP: ${u.registeredIp || '–'} · Letzte IP: ${u.lastIp || '–'}` }),
        el('li', {
          text: `Status: ${u.isAdmin ? 'ADMIN (Geschützt)' : u.banned ? `Gesperrt${u.banExpiresAt ? ` bis ${formatTime(u.banExpiresAt)}` : ' (Permanent)'}${u.banReason ? ` — ${u.banReason}` : ''}` : u.fairplayRestricted ? 'Fair-Play eingeschränkt' : 'OK'}${u.isChatMuted ? ` · Chat-Mute${u.chatMutedUntil === -1 ? ' (Permanent)' : ` bis ${formatTime(u.chatMutedUntil)}`}` : ''}`
        })
      ]);
      sections.push(el('div', { className: 'detail-section' }, [el('h4', { text: 'Konto & IPs' }), infoList]));

      // Admin Notes
      const notesInput = el('textarea', { rows: '3', maxlength: '1000', placeholder: 'Interne Notiz (nur für Admins sichtbar)…' });
      notesInput.value = u.adminNotes || '';
      const saveNotesBtn = el('button', {
        type: 'button',
        className: 'btn btn-sm btn-primary',
        text: 'Notiz speichern',
        onClick: async () => {
          try {
            await fetchJson(`/users/${u.id}/notes`, { method: 'POST', body: JSON.stringify({ notes: notesInput.value.trim() }) });
            showBanner(`Notiz für ${u.username} gespeichert.`);
          } catch (err) {
            showBanner(err.message, true);
          }
        }
      });
      sections.push(el('div', { className: 'detail-section' }, [
        el('h4', { text: 'Interne Admin-Notizen' }),
        notesInput,
        el('div', { className: 'actions-row' }, [saveNotesBtn])
      ]));

      // Elo Adjustment & Password Reset
      const bulletInput = el('input', { type: 'text', value: String(u.eloBullet), 'aria-label': 'Bullet Elo' });
      const blitzInput = el('input', { type: 'text', value: String(u.eloBlitz), 'aria-label': 'Blitz Elo' });
      const rapidInput = el('input', { type: 'text', value: String(u.eloRapid), 'aria-label': 'Rapid Elo' });
      const tempPassSlot = el('div');
      const saveEloBtn = el('button', {
        type: 'button',
        className: 'btn btn-sm btn-ghost',
        text: 'Elo speichern',
        onClick: async () => {
          try {
            await fetchJson(`/users/${u.id}/elo`, {
              method: 'POST',
              body: JSON.stringify({
                eloBullet: Number(bulletInput.value),
                eloBlitz: Number(blitzInput.value),
                eloRapid: Number(rapidInput.value)
              })
            });
            showBanner(`Elo für ${u.username} aktualisiert.`);
            await refreshActiveTab();
          } catch (err) {
            showBanner(err.message, true);
          }
        }
      });
      const resetPwBtn = el('button', {
        type: 'button',
        className: 'btn btn-sm btn-warn',
        text: 'Passwort zurücksetzen',
        onClick: async () => {
          if (!window.confirm(`Einmal-Passwort für "${u.username}" generieren und alle Sitzungen beenden?`)) return;
          try {
            const res = await fetchJson(`/users/${u.id}/reset-password`, { method: 'POST' });
            const codeEl = el('strong', { text: res.tempPassword });
            const copyBtn = el('button', {
              type: 'button',
              className: 'btn btn-sm btn-primary',
              text: 'Kopieren',
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(res.tempPassword);
                  showBanner('Einmal-Passwort kopiert.');
                } catch {
                  showBanner('Kopieren fehlgeschlagen.', true);
                }
              }
            });
            tempPassSlot.replaceChildren(el('div', { className: 'temp-pass-box' }, [
              el('span', {}, ['Neues Passwort: ', codeEl]),
              copyBtn
            ]));
            showBanner(`Passwort für ${u.username} zurückgesetzt.`);
          } catch (err) {
            showBanner(err.message, true);
          }
        }
      });

      sections.push(el('div', { className: 'detail-section' }, [
        el('h4', { text: 'Elo anpassen & Passwort-Reset' }),
        el('div', { className: 'detail-form-grid' }, [
          el('div', { className: 'field-group' }, [el('label', { text: 'Bullet' }), bulletInput]),
          el('div', { className: 'field-group' }, [el('label', { text: 'Blitz' }), blitzInput]),
          el('div', { className: 'field-group' }, [el('label', { text: 'Rapid' }), rapidInput]),
          saveEloBtn
        ]),
        (!u.isAdmin || currentRole === 'owner') ? el('div', { className: 'actions-row' }, [resetPwBtn]) : null,
        tempPassSlot
      ]));

      const shared = Array.isArray(data.sharedIpUsers) ? data.sharedIpUsers : [];
      if (shared.length > 0) {
        sections.push(
          el('div', { className: 'detail-section detail-alert' }, [
            el('h4', { text: `Multi-Account-Hinweis (${shared.length} weitere mit gleicher IP)` }),
            el('ul', { className: 'detail-list' }, shared.map((su) =>
              el('li', { text: `${su.username} (ID ${su.id})${su.banned ? ' [Gesperrt]' : ''}${su.isAdmin ? ' [ADMIN]' : ''} — IP: ${su.lastIp || su.registeredIp}` })
            ))
          ])
        );
      }

      const flags = Array.isArray(data.flags) ? data.flags : [];
      if (flags.length > 0) {
        sections.push(
          el('div', { className: 'detail-section' }, [
            el('h4', { text: `Anti-Cheat-Flags (${flags.length})` }),
            el('ul', { className: 'detail-list' }, flags.map((f) =>
              el('li', { text: `${formatTime(f.createdAt)} · Partie ${f.gameId} · Score ${f.score} (${f.reasons.join(', ')})` })
            ))
          ])
        );
      }

      const reports = Array.isArray(data.reports) ? data.reports : [];
      if (reports.length > 0) {
        sections.push(
          el('div', { className: 'detail-section' }, [
            el('h4', { text: `Meldungen (${reports.length})` }),
            el('ul', { className: 'detail-list' }, reports.map((r) =>
              el('li', { text: `${r.direction === 'received' ? 'Erhalten' : 'Gesendet'} · ${r.reason} (${r.status}) · Partie ${r.gameId}${r.details ? ` — ${r.details}` : ''}` })
            ))
          ])
        );
      }

      const gamesList = Array.isArray(data.recentGames) ? data.recentGames : [];
      sections.push(
        el('div', { className: 'detail-section' }, [
          el('h4', { text: `Letzte Partien (${gamesList.length})` }),
          gamesList.length === 0
            ? el('p', { className: 'muted', text: 'Noch keine Partien.' })
            : el('ul', { className: 'detail-list' }, gamesList.map((g) => {
                const pgnHost = el('div');
                const pgnBtn = el('button', {
                  type: 'button',
                  className: 'btn btn-sm btn-ghost',
                  text: 'PGN',
                  onClick: () => {
                    if (pgnHost.childNodes.length > 0) { pgnHost.replaceChildren(); return; }
                    const text = g.pgn || '*';
                    pgnHost.replaceChildren(
                      el('pre', { className: 'pgn-box', text }),
                      el('button', {
                        type: 'button',
                        className: 'btn btn-sm btn-primary',
                        text: 'PGN kopieren',
                        onClick: async () => {
                          try { await navigator.clipboard.writeText(text); showBanner('PGN kopiert.'); }
                          catch { showBanner('Kopieren fehlgeschlagen.', true); }
                        }
                      })
                    );
                  }
                });
                return el('li', {}, [
                  el('span', { text: `${formatTime(g.createdAt)} · ${g.whiteName} vs ${g.blackName} (${g.result}, ${g.timeControl}) ` }),
                  pgnBtn,
                  pgnHost
                ]);
              }))
        ])
      );

      detailModalBody.replaceChildren(...sections);
    } catch (err) {
      detailModalBody.replaceChildren(el('p', { className: 'form-error', text: err.message }));
    }
  };

  const renderOverview = (data) => {
    const stats = data.stats || {};
    const live = data.live || {};
    updateBadges(stats, live);
    const cards = [
      ['Online (Sockets / Konten)', `${live.onlineSockets ?? 0} / ${live.onlineUsers ?? 0}`],
      ['Aktive Partien', live.activeRooms ?? 0],
      ['Warteschlange', live.queuedPlayers ?? 0],
      ['Accounts (Admins)', `${stats.totalUsers ?? 0} (${stats.adminUsers ?? 0})`],
      ['Gesperrt / Eingeschr.', `${stats.bannedUsers ?? 0} / ${stats.restrictedUsers ?? 0}`],
      ['Aktive IP-Bans', stats.activeIpBans ?? 0],
      ['Offene Meldungen', stats.openReports ?? 0],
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
          ? el('div', { className: 'actions-row' }, [
              el('a', {
                href: `/?watch=${encodeURIComponent(r.id)}`,
                target: '_blank',
                rel: 'noopener',
                className: 'btn btn-sm btn-primary',
                text: 'Zuschauen'
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-sm btn-ghost',
                text: 'Chat leeren',
                onClick: async () => {
                  try {
                    await fetchJson(`/rooms/${encodeURIComponent(r.id)}/clear-chat`, { method: 'POST' });
                    showBanner(`Chat in Raum ${r.id} geleert.`);
                  } catch (err) {
                    showBanner(err.message, true);
                  }
                }
              }),
              el('button', {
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
            ])
          : el('span', { className: 'muted', text: 'Beendet' });

        return el('tr', {}, [
          el('td', { 'data-label': 'Raum', text: r.id }),
          el('td', { 'data-label': 'Status' }, [el('span', { className: `pill ${statusCls}`, text: r.status })]),
          el('td', { 'data-label': 'Modus', text: `${r.timeControl} (${r.category})` }),
          el('td', { 'data-label': 'Weiß', text: fmtPlayer(r.white) }),
          el('td', { 'data-label': 'Schwarz', text: fmtPlayer(r.black) }),
          el('td', { 'data-label': 'Züge', text: String(r.movesCount ?? 0) }),
          el('td', { 'data-label': 'Zuschauer', text: String(r.spectators ?? 0) }),
          el('td', { 'data-label': 'Aktion' }, [actions])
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
          const btns = [
            el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'PGN', onClick: () => showPgnModal(rep.gameId) })
          ];
          if (rep.status !== 'reviewed') {
            btns.push(el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Geprüft', onClick: () => updateReportStatus(rep.id, 'reviewed') }));
          }
          if (rep.status !== 'dismissed') {
            btns.push(el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Verwerfen', onClick: () => updateReportStatus(rep.id, 'dismissed') }));
          }
          if (rep.reportedUserId && !rep.reportedBanned) {
            btns.push(el('button', {
              type: 'button',
              className: 'btn btn-sm btn-danger',
              text: 'Sperren',
              onClick: () => openActionModal({ kind: 'ban', userId: rep.reportedUserId, username: rep.reportedName || `ID ${rep.reportedUserId}` })
            }));
          }

          return el('tr', {}, [
            el('td', { 'data-label': 'Zeit', text: formatTime(rep.createdAt) }),
            el('td', { 'data-label': 'Partie', text: rep.gameId }),
            el('td', { 'data-label': 'Melder', text: rep.reporterName }),
            el('td', { 'data-label': 'Gemeldet' }, [
              rep.reportedUserId
                ? el('button', { type: 'button', className: 'btn-link', text: rep.reportedName || `ID ${rep.reportedUserId}`, onClick: () => openUserDetail(rep.reportedUserId) })
                : el('span', { text: '–' })
            ]),
            el('td', { 'data-label': 'Grund' }, [
              el('strong', { text: rep.reason }),
              rep.details ? el('div', { className: 'muted', text: rep.details }) : null
            ]),
            el('td', { 'data-label': 'Status' }, [el('span', { className: `pill ${pillCls}`, text: rep.status })]),
            el('td', { 'data-label': 'Aktionen' }, [el('div', { className: 'actions-row' }, btns)])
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
            el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'PGN', onClick: () => showPgnModal(f.gameId) }),
            el('button', { type: 'button', className: 'btn btn-sm btn-warn', text: f.userRestricted ? 'Freigeben' : 'Einschränken', onClick: () => restrictUser(f.userId, f.username, !f.userRestricted) }),
            f.userBanned
              ? el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Entsperren', onClick: () => unbanUser(f.userId, f.username) })
              : el('button', { type: 'button', className: 'btn btn-sm btn-danger', text: 'Sperren', onClick: () => openActionModal({ kind: 'ban', userId: f.userId, username: f.username }) }),
            el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Flags löschen', onClick: () => clearFlags(f.userId, f.username) })
          ];
          return el('tr', {}, [
            el('td', { 'data-label': 'Zeit', text: formatTime(f.createdAt) }),
            el('td', { 'data-label': 'Spieler' }, [el('button', { type: 'button', className: 'btn-link', text: f.username, onClick: () => openUserDetail(f.userId) })]),
            el('td', { 'data-label': 'Partie', text: f.gameId }),
            el('td', { 'data-label': 'Score' }, [el('span', { className: `pill ${scoreCls}`, text: String(f.score) })]),
            el('td', { 'data-label': 'Gründe' }, [
              el('div', { text: (f.reasons || []).join(', ') || '–' }),
              f.stats && Object.keys(f.stats).length > 0
                ? el('div', { className: 'muted', text: JSON.stringify(f.stats) })
                : null
            ]),
            el('td', { 'data-label': 'Status' }, [el('span', { className: `pill ${statusCls}`, text: statusText })]),
            el('td', { 'data-label': 'Aktionen' }, [el('div', { className: 'actions-row' }, actions)])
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
          ? (u.banExpiresAt ? `Gesperrt bis ${formatTime(u.banExpiresAt)}` : 'Gesperrt')
          : u.fairplayRestricted
            ? 'Eingeschränkt'
            : 'OK';
        const ipText = u.lastIp || u.registeredIp || '–';
        const regHint = u.registeredIp && u.lastIp && u.registeredIp !== u.lastIp
          ? `Reg: ${u.registeredIp}`
          : '';

        const closeMenuOnClick = (fn) => (ev) => {
          const det = ev.target.closest('details');
          if (det) det.open = false;
          fn(ev);
        };

        const menuItems = [];
        if (currentRole === 'owner') {
          menuItems.push(
            el('button', {
              type: 'button',
              className: u.isAdmin ? 'btn btn-sm btn-ghost' : 'btn btn-sm btn-primary',
              text: u.isAdmin ? 'Admin entziehen' : 'Admin geben',
              onClick: closeMenuOnClick(() => toggleAdmin(u.id, u.username, !u.isAdmin))
            })
          );
        }
        if (!u.isAdmin) {
          menuItems.push(
            el('button', {
              type: 'button',
              className: 'btn btn-sm btn-warn',
              text: u.fairplayRestricted ? 'Freigeben' : 'Einschränken',
              onClick: closeMenuOnClick(() => restrictUser(u.id, u.username, !u.fairplayRestricted))
            }),
            u.isChatMuted
              ? el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Entmuten', onClick: closeMenuOnClick(() => unmuteUser(u.id, u.username)) })
              : el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Mute', onClick: closeMenuOnClick(() => openActionModal({ kind: 'mute', userId: u.id, username: u.username })) }),
            !u.banned && (u.lastIp || u.registeredIp)
              ? el('button', { type: 'button', className: 'btn btn-sm btn-danger-outline', text: 'IP bannen', onClick: closeMenuOnClick(() => openActionModal({ kind: 'ban', userId: u.id, username: u.username, defaultBanIp: true })) })
              : null,
            el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Kick', onClick: closeMenuOnClick(() => kickUser(u.id, u.username)) }),
            u.flagCount > 0 || u.fairplayWarnings > 0
              ? el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Flags löschen', onClick: closeMenuOnClick(() => clearFlags(u.id, u.username)) })
              : null,
            el('button', { type: 'button', className: 'btn btn-sm btn-danger-outline', text: 'Löschen', onClick: closeMenuOnClick(() => deleteUser(u.id, u.username)) })
          );
        }

        const primaryBtns = [
          el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Details', onClick: () => openUserDetail(u.id) })
        ];
        if (!u.isAdmin) {
          primaryBtns.push(
            u.banned
              ? el('button', { type: 'button', className: 'btn btn-sm btn-primary', text: 'Entsperren', onClick: () => unbanUser(u.id, u.username) })
              : el('button', { type: 'button', className: 'btn btn-sm btn-danger', text: 'Sperren', onClick: () => openActionModal({ kind: 'ban', userId: u.id, username: u.username }) })
          );
        } else {
          primaryBtns.push(el('span', { className: 'pill pill-admin', text: 'Geschützt' }));
        }
        if (menuItems.filter(Boolean).length > 0) {
          primaryBtns.push(
            el('details', { className: 'action-menu' }, [
              el('summary', { className: 'btn btn-sm btn-ghost', 'aria-label': `Weitere Aktionen für ${u.username}`, text: '⋯' }),
              el('div', { className: 'action-menu-list' }, menuItems)
            ])
          );
        }

        return el('tr', {}, [
          el('td', { 'data-label': 'Benutzer' }, [
            el('div', {}, [
              u.online ? el('span', { className: 'online-dot', title: 'Gerade online' }) : null,
              el('button', { type: 'button', className: 'btn-link', text: u.username, onClick: () => openUserDetail(u.id) }),
              u.isAdmin ? el('span', { className: 'pill pill-admin', text: 'ADMIN' }) : null
            ]),
            el('div', { className: 'muted', text: `ID ${u.id} · seit ${formatTime(u.createdAt)}${u.adminNotes ? ' · Notiz' : ''}` })
          ]),
          el('td', { 'data-label': 'Elo', text: `${u.eloBullet} / ${u.eloBlitz} / ${u.eloRapid}` }),
          el('td', { 'data-label': 'Partien', text: `${u.gamesPlayed} (${u.wins}S/${u.draws}U/${u.losses}N)` }),
          el('td', { 'data-label': 'IP' }, [
            el('div', { text: ipText }),
            regHint ? el('div', { className: 'muted', text: regHint }) : null
          ]),
          el('td', { 'data-label': 'Fair-Play', text: `${u.fairplayWarnings} Warn. · ${u.flagCount} Flags` }),
          el('td', { 'data-label': 'Status' }, [
            el('span', { className: `pill ${statusCls}`, text: statusText }),
            u.isChatMuted ? el('div', {}, [el('span', { className: 'pill pill-mute', text: 'Muted' })]) : null,
            u.banned && u.banReason ? el('div', { className: 'muted', text: u.banReason }) : null
          ]),
          el('td', { 'data-label': 'Aktionen' }, [el('div', { className: 'actions-row' }, primaryBtns)])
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
    } else {
      ipBansBody.replaceChildren(
        ...items.map((item) =>
          el('tr', {}, [
            el('td', { 'data-label': 'IP' }, [el('strong', { text: item.ip })]),
            el('td', { 'data-label': 'Grund', text: item.reason || '–' }),
            el('td', { 'data-label': 'Ablauf', text: item.expiresAt ? formatTime(item.expiresAt) : 'Permanent' }),
            el('td', { 'data-label': 'Erstellt', text: formatTime(item.createdAt) }),
            el('td', { 'data-label': 'Aktion' }, [
              el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'Entbannen', onClick: () => removeIpBan(item.id, item.ip) })
            ])
          ])
        )
      );
    }

    if (ipWlBody) {
      const wl = Array.isArray(data.whitelist) ? data.whitelist : [];
      if (wl.length === 0) {
        setEmptyRow(ipWlBody, 4, 'Keine IP-Ausnahmen eingetragen.');
      } else {
        ipWlBody.replaceChildren(
          ...wl.map((entry) =>
            el('tr', {}, [
              el('td', { 'data-label': 'IP' }, [el('strong', { text: entry.ip })]),
              el('td', { 'data-label': 'Notiz', text: entry.note || '–' }),
              el('td', { 'data-label': 'Erstellt', text: formatTime(entry.createdAt) }),
              el('td', { 'data-label': 'Aktion' }, [
                el('button', {
                  type: 'button',
                  className: 'btn btn-sm btn-danger-outline',
                  text: 'Entfernen',
                  onClick: async () => {
                    if (!window.confirm(`IP ${entry.ip} von der Whitelist entfernen?`)) return;
                    try {
                      await fetchJson(`/ip-whitelist/${entry.id}`, { method: 'DELETE' });
                      showBanner(`IP ${entry.ip} von Whitelist entfernt.`);
                      await loadIpBans();
                    } catch (err) {
                      showBanner(err.message, true);
                    }
                  }
                })
              ])
            ])
          )
        );
      }
    }
  };

  const renderAudit = (data) => {
    const items = Array.isArray(data.items) ? data.items : [];
    lastAuditItems = items;
    auditCount.textContent = `${items.length} ${items.length === 1 ? 'Eintrag' : 'Einträge'}`;
    if (items.length === 0) {
      setEmptyRow(auditBody, 5, 'Keine passenden Audit-Einträge.');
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
    const params = new URLSearchParams();
    if (userSearch.value.trim()) params.set('q', userSearch.value.trim());
    if (activeUserFilter && activeUserFilter !== 'all') params.set('filter', activeUserFilter);
    if (userSort && userSort.value && userSort.value !== 'default') params.set('sort', userSort.value);
    const qs = params.toString();
    const data = await fetchJson(`/users${qs ? `?${qs}` : ''}`);
    renderUsers(data);
  };

  const loadIpBans = async () => {
    const data = await fetchJson('/ip-bans');
    renderIpBans(data);
  };

  const loadSettings = async () => {
    const data = await fetchJson('/settings');
    settingAnnouncement.value = data.announcement || '';
    settingRegPaused.checked = Boolean(data.registrationsPaused);
    if (settingMaintenance) settingMaintenance.checked = Boolean(data.maintenanceMode);
    settingMaxAcc.value = String(data.maxAccountsPerIp ?? 1);
  };

  const loadAudit = async () => {
    const params = new URLSearchParams();
    if (auditActionFilter.value) params.set('action', auditActionFilter.value);
    if (auditSearch.value.trim()) params.set('q', auditSearch.value.trim());
    const qs = params.toString();
    const data = await fetchJson(`/audit${qs ? `?${qs}` : ''}`);
    renderAudit(data);
  };

  const refreshActiveTab = async () => {
    try {
      livePill.textContent = 'Lädt…';
      livePill.className = 'pill pill-warn';
      if (activeTab === 'overview') await loadOverview();
      else {
        const ov = await fetchJson('/overview');
        updateBadges(ov.stats, ov.live);
        if (activeTab === 'fairplay') await loadFairPlay();
        else if (activeTab === 'users') await loadUsers();
        else if (activeTab === 'ipbans') await loadIpBans();
        else if (activeTab === 'settings') await loadSettings();
        else if (activeTab === 'audit') await loadAudit();
      }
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
      await fetchJson(`/users/${userId}/restrict`, { method: 'POST', body: JSON.stringify({ restricted }) });
      showBanner(`${username}: ${restricted ? 'eingeschränkt' : 'wieder freigegeben'}.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const unbanUser = async (userId, username) => {
    try {
      await fetchJson(`/users/${userId}/ban`, { method: 'POST', body: JSON.stringify({ banned: false }) });
      showBanner(`${username}: entsperrt.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const unmuteUser = async (userId, username) => {
    try {
      await fetchJson(`/users/${userId}/mute`, { method: 'POST', body: JSON.stringify({ muted: false }) });
      showBanner(`${username}: wieder entmutet.`);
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
      await fetchJson(`/reports/${reportId}/status`, { method: 'POST', body: JSON.stringify({ status }) });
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
      await fetchJson(`/users/${userId}/admin`, { method: 'POST', body: JSON.stringify({ isAdmin }) });
      showBanner(`${username}: ${isAdmin ? 'Admin-Rechte erteilt' : 'Admin-Rechte entzogen'}.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  actionPresetWrap.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-preset]');
    if (!chip) return;
    actionReasonInput.value = chip.dataset.preset || '';
  });
  actionModalClose.addEventListener('click', closeActionModal);
  actionModalCancel.addEventListener('click', closeActionModal);
  actionModal.addEventListener('click', (e) => { if (e.target === actionModal) closeActionModal(); });

  actionModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!pendingAction) return;
    const { kind, userId, username } = pendingAction;
    const durationHours = actionDurationSelect.value ? Number(actionDurationSelect.value) : null;
    try {
      if (kind === 'mute') {
        await fetchJson(`/users/${userId}/mute`, { method: 'POST', body: JSON.stringify({ muted: true, durationHours }) });
        showBanner(`${username}: im Chat stummgeschaltet.`);
      } else {
        const res = await fetchJson(`/users/${userId}/ban`, {
          method: 'POST',
          body: JSON.stringify({
            banned: true,
            banIp: actionBanIpCheckbox.checked,
            reason: actionReasonInput.value.trim(),
            durationHours
          })
        });
        showBanner(`${username}: gesperrt${res.bannedIp ? ` (+ IP ${res.bannedIp.ip})` : ''}.`);
      }
      closeActionModal();
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  detailModalClose.addEventListener('click', () => detailModal.classList.add('is-hidden'));
  detailModal.addEventListener('click', (e) => { if (e.target === detailModal) detailModal.classList.add('is-hidden'); });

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
      const res = await fetchJson('/ip-bans', { method: 'POST', body: JSON.stringify({ ip, reason, durationHours }) });
      ipBanAddress.value = '';
      ipBanReason.value = '';
      ipBanDuration.value = '';
      showBanner(`IP ${res.ban.ip} gesperrt (${res.disconnected} Socket(s) getrennt).`);
      await loadIpBans();
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  if (ipWhitelistForm) {
    ipWhitelistForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const ip = ipWlAddress.value.trim();
      const note = ipWlNote.value.trim();
      if (!ip) {
        showBanner('Bitte eine IP-Adresse eingeben.', true);
        return;
      }
      try {
        const res = await fetchJson('/ip-whitelist', { method: 'POST', body: JSON.stringify({ ip, note }) });
        ipWlAddress.value = '';
        ipWlNote.value = '';
        showBanner(`IP ${res.entry.ip} zur Whitelist hinzugefügt.`);
        await loadIpBans();
      } catch (err) {
        showBanner(err.message, true);
      }
    });
  }

  if (userFilterChips) {
    userFilterChips.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-filter]');
      if (!chip) return;
      activeUserFilter = chip.dataset.filter || 'all';
      userFilterChips.querySelectorAll('.chip-btn').forEach((b) => {
        b.classList.toggle('is-active', b === chip);
      });
      loadUsers().catch((e) => showBanner(e.message, true));
    });
  }

  if (userSort) {
    userSort.addEventListener('change', () => {
      loadUsers().catch((e) => showBanner(e.message, true));
    });
  }

  settingsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const res = await fetchJson('/settings', {
        method: 'POST',
        body: JSON.stringify({
          announcement: settingAnnouncement.value.trim(),
          registrationsPaused: settingRegPaused.checked,
          maintenanceMode: settingMaintenance ? settingMaintenance.checked : false,
          maxAccountsPerIp: Number(settingMaxAcc.value)
        })
      });
      showBanner(`Live-Einstellungen gespeichert${res.disconnected ? ` (${res.disconnected} Nicht-Admin-Socket(s) getrennt)` : ''}.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  clearAnnouncementBtn.addEventListener('click', async () => {
    settingAnnouncement.value = '';
    try {
      await fetchJson('/settings', { method: 'POST', body: JSON.stringify({ announcement: '' }) });
      showBanner('Ankündigungs-Banner entfernt.');
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  auditFilterBtn.addEventListener('click', () => loadAudit().catch((e) => showBanner(e.message, true)));
  auditActionFilter.addEventListener('change', () => loadAudit().catch((e) => showBanner(e.message, true)));
  auditSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      loadAudit().catch((err) => showBanner(err.message, true));
    }
  });

  auditExportBtn.addEventListener('click', () => {
    const header = ['Zeitpunkt', 'Aktion', 'Ziel', 'Details', 'IP'];
    const lines = [header.map(csvCell).join(',')];
    for (const row of lastAuditItems) {
      lines.push([row.createdAt, row.action, row.target, row.details, row.adminIp].map(csvCell).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schach-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  autoRefreshBtn.addEventListener('click', () => {
    if (autoRefreshTimer) {
      stopAutoRefresh();
    } else {
      autoRefreshTimer = setInterval(refreshActiveTab, 10000);
      autoRefreshBtn.setAttribute('aria-pressed', 'true');
      autoRefreshBtn.classList.add('btn-active-toggle');
      autoRefreshBtn.textContent = 'Auto-Refresh: 10s';
      refreshActiveTab();
    }
  });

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
      const res = await fetchJson('/login', { method: 'POST', body: JSON.stringify({ token }) });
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
    try { await fetchJson('/logout', { method: 'POST' }); } catch {}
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
