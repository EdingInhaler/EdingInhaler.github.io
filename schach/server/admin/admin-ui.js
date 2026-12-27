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
  const activityChart = document.getElementById('activity-chart');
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
  const userSelectAll = document.getElementById('user-select-all');
  const bulkBar = document.getElementById('bulk-bar');
  const bulkCount = document.getElementById('bulk-count');
  const bulkKickBtn = document.getElementById('bulk-kick-btn');
  const bulkBanBtn = document.getElementById('bulk-ban-btn');
  const bulkDeleteBtn = document.getElementById('bulk-delete-btn');
  const cleanupInactiveBtn = document.getElementById('cleanup-inactive-btn');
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
  const settingChatDisabled = document.getElementById('setting-chat-disabled');
  const settingAnticheatLevel = document.getElementById('setting-anticheat-level');
  const settingMaxAcc = document.getElementById('setting-max-acc');
  const clearAnnouncementBtn = document.getElementById('clear-announcement-btn');
  const seasonResetBtn = document.getElementById('season-reset-btn');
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
  const actionReasonLabel = document.getElementById('action-reason-label');
  const actionReasonInput = document.getElementById('action-reason-input');
  const actionDurationGroup = document.getElementById('action-duration-group');
  const actionDurationSelect = document.getElementById('action-duration-select');
  const actionBanIpWrap = document.getElementById('action-ban-ip-wrap');
  const actionBanIpCheckbox = document.getElementById('action-ban-ip-checkbox');
  const actionRefundEloWrap = document.getElementById('action-refund-elo-wrap');
  const actionRefundEloCheckbox = document.getElementById('action-refund-elo-checkbox');
  const actionModalConfirm = document.getElementById('action-modal-confirm');

  const activityTotals = document.getElementById('activity-totals');
  const recentAuditList = document.getElementById('recent-audit-list');
  const usersExportBtn = document.getElementById('users-export-btn');
  const gamesSearch = document.getElementById('games-search');
  const gamesModeFilter = document.getElementById('games-mode-filter');
  const gamesSearchBtn = document.getElementById('games-search-btn');
  const gamesBody = document.getElementById('games-body');

  const cmdOpenBtn = document.getElementById('cmd-open-btn');
  const cmdModal = document.getElementById('cmd-modal');
  const cmdInput = document.getElementById('cmd-input');
  const cmdResults = document.getElementById('cmd-results');
  const toastStack = document.getElementById('toast-stack');

  const detailModal = document.getElementById('user-detail-modal');
  const detailModalTitle = document.getElementById('detail-modal-title');
  const detailModalClose = document.getElementById('detail-modal-close');
  const detailModalBody = document.getElementById('detail-modal-body');

  const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
  const tabPanels = {
    overview: document.getElementById('tab-overview'),
    fairplay: document.getElementById('tab-fairplay'),
    users: document.getElementById('tab-users'),
    games: document.getElementById('tab-games'),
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
  let lastUserItems = [];
  let pendingAction = null;
  let cmdTimer = null;
  const selectedUserIds = new Set();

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
    if (toastStack && text) {
      const toast = el('div', { className: `toast-item${isError ? ' is-error' : ''}`, text });
      toastStack.appendChild(toast);
      while (toastStack.children.length > 4) toastStack.firstChild.remove();
      setTimeout(() => toast.remove(), 4200);
    }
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

  const MODAL_PRESETS = {
    ban: ['Engine-Nutzung', 'Stalling', 'Beleidigung', 'Multi-Account'],
    warn: ['Kein Stalling', 'Fair-Play beachten', 'Chat-Regeln einhalten', 'Respektvoller Umgang'],
    room_msg: ['Bitte zügig spielen', 'Fair-Play-Hinweis', 'Server-Update in 5 Min.']
  };

  const openActionModal = ({ kind, userId = null, username = '', roomId = '', defaultBanIp = false }) => {
    pendingAction = { kind, userId, username, roomId };
    actionReasonInput.value = '';
    actionDurationSelect.value = kind === 'mute' ? '24' : '';
    actionBanIpCheckbox.checked = Boolean(defaultBanIp);
    if (actionRefundEloCheckbox) actionRefundEloCheckbox.checked = false;

    const presets = MODAL_PRESETS[kind] || [];
    actionPresetWrap.replaceChildren(
      ...presets.map((txt) => el('button', { type: 'button', className: 'chip-btn', 'data-preset': txt, text: txt }))
    );
    actionPresetWrap.classList.toggle('is-hidden', presets.length === 0);

    if (kind === 'mute') {
      actionModalTitle.textContent = `Chat-Mute: ${username}`;
      actionReasonGroup.classList.add('is-hidden');
      actionDurationGroup?.classList.remove('is-hidden');
      actionBanIpWrap.classList.add('is-hidden');
      actionRefundEloWrap?.classList.add('is-hidden');
      actionModalConfirm.textContent = 'Stummschalten';
      actionModalConfirm.className = 'btn btn-warn';
    } else if (kind === 'warn') {
      actionModalTitle.textContent = `Verwarnung senden: ${username}`;
      if (actionReasonLabel) actionReasonLabel.textContent = 'Verwarnungsgrund';
      actionReasonInput.placeholder = 'Grund für die Verwarnung…';
      actionReasonGroup.classList.remove('is-hidden');
      actionDurationGroup?.classList.add('is-hidden');
      actionBanIpWrap.classList.add('is-hidden');
      actionRefundEloWrap?.classList.add('is-hidden');
      actionModalConfirm.textContent = 'Verwarnung senden';
      actionModalConfirm.className = 'btn btn-warn';
    } else if (kind === 'room_msg') {
      actionModalTitle.textContent = `Admin-Nachricht: Raum ${roomId}`;
      if (actionReasonLabel) actionReasonLabel.textContent = 'Nachricht (erscheint als 🛡️ Admin)';
      actionReasonInput.placeholder = 'Nachricht an den Raum…';
      actionReasonGroup.classList.remove('is-hidden');
      actionDurationGroup?.classList.add('is-hidden');
      actionBanIpWrap.classList.add('is-hidden');
      actionRefundEloWrap?.classList.add('is-hidden');
      actionModalConfirm.textContent = 'Nachricht senden';
      actionModalConfirm.className = 'btn btn-primary';
    } else {
      actionModalTitle.textContent = `Konto sperren: ${username}`;
      if (actionReasonLabel) actionReasonLabel.textContent = 'Grund (optional)';
      actionReasonInput.placeholder = 'Grund eingeben…';
      actionReasonGroup.classList.remove('is-hidden');
      actionDurationGroup?.classList.remove('is-hidden');
      actionBanIpWrap.classList.remove('is-hidden');
      actionRefundEloWrap?.classList.remove('is-hidden');
      actionModalConfirm.textContent = 'Sperren';
      actionModalConfirm.className = 'btn btn-danger';
    }
    actionModal.classList.remove('is-hidden');
    if (kind !== 'mute') setTimeout(() => actionReasonInput.focus(), 20);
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

      // Rename user
      const renameInput = el('input', { type: 'text', maxlength: '20', value: u.username, 'aria-label': 'Neuer Benutzername' });
      const renameBtn = el('button', {
        type: 'button',
        className: 'btn btn-sm btn-ghost',
        text: 'Umbenennen',
        onClick: async () => {
          const nextName = renameInput.value.trim();
          if (!nextName || nextName === u.username) return;
          try {
            const res = await fetchJson(`/users/${u.id}/rename`, { method: 'POST', body: JSON.stringify({ username: nextName }) });
            u.username = res.user.username;
            detailModalTitle.textContent = `Spieler: ${u.username}`;
            showBanner(`${res.oldUsername} umbenannt zu ${res.user.username}.`);
            await refreshActiveTab();
          } catch (err) {
            showBanner(err.message, true);
          }
        }
      });
      sections.push(el('div', { className: 'detail-section' }, [
        el('h4', { text: 'Benutzer umbenennen' }),
        el('div', { className: 'rename-row' }, [renameInput, renameBtn])
      ]));

      // Admin Warnings
      const warnings = Array.isArray(data.warnings) ? data.warnings : [];
      const warnBtn = !u.isAdmin
        ? el('button', {
            type: 'button',
            className: 'btn btn-sm btn-warn',
            text: 'Verwarnen',
            onClick: () => {
              detailModal.classList.add('is-hidden');
              openActionModal({ kind: 'warn', userId: u.id, username: u.username });
            }
          })
        : null;
      const refundBtn = !u.isAdmin
        ? el('button', {
            type: 'button',
            className: 'btn btn-sm btn-ghost',
            text: 'Elo der Gegner erstatten (30T)',
            onClick: async () => {
              if (!window.confirm(`Alle von Gegnern gegen "${u.username}" verlorenen Elo-Punkte der letzten 30 Tage zurückerstatten?`)) return;
              try {
                const res = await fetchJson(`/users/${u.id}/refund-elo`, { method: 'POST', body: JSON.stringify({ days: 30 }) });
                showBanner(res.gamesRefunded > 0
                  ? `${res.totalPointsRefunded} Elo an ${res.playersRefunded} Gegner erstattet (${res.gamesRefunded} Partien).`
                  : 'Keine offenen Elo-Verluste gegen diesen Spieler.');
                await refreshActiveTab();
              } catch (err) {
                showBanner(err.message, true);
              }
            }
          })
        : null;
      sections.push(el('div', { className: 'detail-section' }, [
        el('h4', { text: `Admin-Verwarnungen (${warnings.length})` }),
        warnings.length === 0
          ? el('p', { className: 'muted', text: 'Keine Verwarnungen.' })
          : el('ul', { className: 'detail-list' }, warnings.map((w) =>
              el('li', { text: `${formatTime(w.createdAt)} · ${w.issuedBy}: ${w.reason}` })
            )),
        (warnBtn || refundBtn) ? el('div', { className: 'actions-row' }, [warnBtn, refundBtn]) : null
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

  const syncBulkBar = () => {
    if (!bulkBar || !bulkCount) return;
    const count = selectedUserIds.size;
    bulkBar.classList.toggle('is-hidden', count === 0);
    bulkCount.textContent = `${count} ausgewählt`;
  };

  const renderActivityChart = (days = []) => {
    if (!activityChart) return;
    const list = Array.isArray(days) ? days : [];
    if (list.length === 0) {
      activityChart.replaceChildren(el('p', { className: 'muted', text: 'Keine Aktivitätsdaten.' }));
      return;
    }
    const sumUsers = list.reduce((acc, d) => acc + Number(d.users || 0), 0);
    const sumGames = list.reduce((acc, d) => acc + Number(d.games || 0), 0);
    if (activityTotals) {
      activityTotals.textContent = `7T: ${sumUsers} neue Konten · ${sumGames} Partien`;
    }
    const maxVal = Math.max(1, ...list.flatMap((d) => [Number(d.users || 0), Number(d.games || 0)]));
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 420 140');
    svg.setAttribute('class', 'activity-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '7-Tage-Aktivität: neue Accounts und gespielte Partien');
    const mkSvg = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      return n;
    };
    const baseLine = mkSvg('line', { x1: 12, y1: 112, x2: 408, y2: 112, stroke: 'rgba(255,255,255,0.16)', 'stroke-width': 1 });
    svg.appendChild(baseLine);
    list.forEach((d, idx) => {
      const cx = 36 + idx * 56;
      const uVal = Number(d.users || 0);
      const gVal = Number(d.games || 0);
      const uH = Math.round((uVal / maxVal) * 84);
      const gH = Math.round((gVal / maxVal) * 84);
      const rU = mkSvg('rect', { x: cx - 14, y: 112 - uH, width: 12, height: Math.max(2, uH), rx: 3, fill: '#81b64c' });
      const tU = mkSvg('title', {});
      tU.textContent = `${d.label}: ${uVal} neue Accounts`;
      rU.appendChild(tU);
      svg.appendChild(rU);

      const rG = mkSvg('rect', { x: cx + 2, y: 112 - gH, width: 12, height: Math.max(2, gH), rx: 3, fill: '#e8a838' });
      const tG = mkSvg('title', {});
      tG.textContent = `${d.label}: ${gVal} Partien`;
      rG.appendChild(tG);
      svg.appendChild(rG);

      const lbl = mkSvg('text', { x: cx, y: 130, 'text-anchor': 'middle', fill: '#b3afa7', 'font-size': 10 });
      lbl.textContent = d.label || '';
      svg.appendChild(lbl);
      const val = mkSvg('text', { x: cx, y: Math.max(12, 108 - Math.max(uH, gH)), 'text-anchor': 'middle', fill: '#f3f1ed', 'font-size': 9 });
      val.textContent = `${uVal}/${gVal}`;
      svg.appendChild(val);
    });
    activityChart.replaceChildren(svg);
  };

  const renderRecentAudit = (items = []) => {
    if (!recentAuditList) return;
    if (!items.length) {
      recentAuditList.replaceChildren(el('li', { className: 'muted', text: 'Noch keine Ereignisse.' }));
      return;
    }
    recentAuditList.replaceChildren(
      ...items.map((a) =>
        el('li', {}, [
          el('div', { className: 'recent-feed-top' }, [
            el('strong', { text: a.action }),
            el('span', { className: 'muted', text: formatTime(a.createdAt) })
          ]),
          el('span', { className: 'muted', text: `${a.target || '–'}${a.details ? ` · ${a.details}` : ''}` })
        ])
      )
    );
  };

  const renderOverview = (data) => {
    const stats = data.stats || {};
    const live = data.live || {};
    const sys = data.system || {};
    updateBadges(stats, live);
    renderActivityChart(data.activity7d || []);
    renderRecentAudit(data.recentAudit || []);
    const cards = [
      ['Online (Sockets / Konten)', `${live.onlineSockets ?? 0} / ${live.onlineUsers ?? 0}`],
      ['Aktive Partien', live.activeRooms ?? 0],
      ['Accounts (Admins)', `${stats.totalUsers ?? 0} (${stats.adminUsers ?? 0})`],
      ['Gesperrt / Eingeschr.', `${stats.bannedUsers ?? 0} / ${stats.restrictedUsers ?? 0}`],
      ['Aktive IP-Bans', stats.activeIpBans ?? 0],
      ['Offene Meldungen', stats.openReports ?? 0],
      ['RAM (RSS / Heap)', `${sys.rssMb ?? 0} / ${sys.heapMb ?? 0} MB`],
      ['DB / Uptime', `${sys.dbSizeMb ?? 0} MB · ${formatUptime(live.uptimeSec)}`]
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
                className: 'btn btn-sm btn-warn',
                text: 'Nachricht',
                onClick: () => openActionModal({ kind: 'room_msg', roomId: r.id })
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
    lastUserItems = users;
    const visibleNonAdminIds = new Set(users.filter((u) => !u.isAdmin).map((u) => u.id));
    for (const id of Array.from(selectedUserIds)) {
      if (!visibleNonAdminIds.has(id)) selectedUserIds.delete(id);
    }
    if (userSelectAll) userSelectAll.checked = visibleNonAdminIds.size > 0 && selectedUserIds.size === visibleNonAdminIds.size;
    syncBulkBar();
    if (users.length === 0) {
      setEmptyRow(usersBody, 8, 'Keine Benutzer gefunden.');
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

        const cb = el('input', { type: 'checkbox', 'aria-label': `${u.username} auswählen` });
        cb.disabled = Boolean(u.isAdmin);
        cb.checked = selectedUserIds.has(u.id);
        cb.dataset.userSelectId = String(u.id);
        cb.addEventListener('change', () => {
          if (cb.checked) selectedUserIds.add(u.id);
          else selectedUserIds.delete(u.id);
          syncBulkBar();
        });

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
              text: 'Verwarnen',
              onClick: closeMenuOnClick(() => openActionModal({ kind: 'warn', userId: u.id, username: u.username }))
            }),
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
          el('td', { 'data-label': 'Auswahl' }, [cb]),
          el('td', { 'data-label': 'Benutzer' }, [
            el('div', {}, [
              u.online ? el('span', { className: 'online-dot', title: 'Gerade online' }) : null,
              el('button', { type: 'button', className: 'btn-link', text: u.username, onClick: () => openUserDetail(u.id) }),
              u.isAdmin ? el('span', { className: 'pill pill-admin', text: 'ADMIN' }) : null
            ]),
            el('div', { className: 'muted', text: `ID ${u.id} · seit ${formatTime(u.createdAt)}${u.adminNotes ? ' · Notiz' : ''}${u.adminWarningCount > 0 ? ` · ${u.adminWarningCount} Verw.` : ''}` })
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

  const deleteGame = async (gameId) => {
    if (!window.confirm(`Partie "${gameId}" wirklich unwiderruflich löschen?`)) return;
    try {
      await fetchJson(`/games/${encodeURIComponent(gameId)}`, { method: 'DELETE' });
      showBanner(`Partie ${gameId} gelöscht.`);
      await loadGames();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  const renderGames = (data) => {
    if (!gamesBody) return;
    const items = Array.isArray(data.items) ? data.items : [];
    if (items.length === 0) {
      setEmptyRow(gamesBody, 6, 'Keine passenden Partien gefunden.');
      return;
    }
    const fmtDelta = (val) => {
      const n = Number(val || 0);
      if (!n) return '';
      return ` (${n > 0 ? `+${n}` : n})`;
    };
    gamesBody.replaceChildren(
      ...items.map((g) => {
        const whiteLabel = `${g.whiteName || 'Weiß'}${fmtDelta(g.whiteEloDelta)}`;
        const blackLabel = `${g.blackName || 'Schwarz'}${fmtDelta(g.blackEloDelta)}`;
        const modeText = `${g.mode === 'bot' ? 'Bot' : 'Online'} · ${g.timeControl || g.category || '–'} · ${g.movesCount ?? 0} Züge`;
        return el('tr', {}, [
          el('td', { 'data-label': 'Zeit', text: formatTime(g.createdAt) }),
          el('td', { 'data-label': 'Partie-ID' }, [
            el('div', { text: g.id }),
            g.opening ? el('div', { className: 'muted', text: g.opening }) : null
          ]),
          el('td', { 'data-label': 'Spieler' }, [
            el('div', { text: `${whiteLabel} vs ${blackLabel}` }),
            g.eloRefunded ? el('div', {}, [el('span', { className: 'pill pill-ok', text: 'Elo erstattet' })]) : null
          ]),
          el('td', { 'data-label': 'Modus / Züge', text: modeText }),
          el('td', { 'data-label': 'Ergebnis', text: `${g.result || '*'}${g.reason ? ` (${g.reason})` : ''}` }),
          el('td', { 'data-label': 'Aktionen' }, [
            el('div', { className: 'actions-row' }, [
              el('button', { type: 'button', className: 'btn btn-sm btn-ghost', text: 'PGN', onClick: () => showPgnModal(g.id) }),
              el('button', { type: 'button', className: 'btn btn-sm btn-danger-outline', text: 'Löschen', onClick: () => deleteGame(g.id) })
            ])
          ])
        ]);
      })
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

  const loadGames = async () => {
    const params = new URLSearchParams();
    if (gamesSearch && gamesSearch.value.trim()) params.set('q', gamesSearch.value.trim());
    if (gamesModeFilter && gamesModeFilter.value && gamesModeFilter.value !== 'all') params.set('mode', gamesModeFilter.value);
    const qs = params.toString();
    const data = await fetchJson(`/games${qs ? `?${qs}` : ''}`);
    renderGames(data);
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
    if (settingChatDisabled) settingChatDisabled.checked = Boolean(data.globalChatDisabled);
    if (settingAnticheatLevel) settingAnticheatLevel.value = data.antiCheatLevel || 'normal';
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
        else if (activeTab === 'games') await loadGames();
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
    const { kind, userId, username, roomId } = pendingAction;
    const durationHours = actionDurationSelect.value ? Number(actionDurationSelect.value) : null;
    try {
      if (kind === 'mute') {
        await fetchJson(`/users/${userId}/mute`, { method: 'POST', body: JSON.stringify({ muted: true, durationHours }) });
        showBanner(`${username}: im Chat stummgeschaltet.`);
      } else if (kind === 'warn') {
        const reason = actionReasonInput.value.trim();
        if (!reason) {
          showBanner('Bitte einen Verwarnungsgrund eingeben.', true);
          return;
        }
        const res = await fetchJson(`/users/${userId}/warn`, { method: 'POST', body: JSON.stringify({ reason }) });
        showBanner(`${username}: verwarnt${res.notified ? ' (live zugestellt)' : ''}.`);
      } else if (kind === 'room_msg') {
        const text = actionReasonInput.value.trim();
        if (!text) {
          showBanner('Bitte eine Nachricht eingeben.', true);
          return;
        }
        await fetchJson(`/rooms/${encodeURIComponent(roomId)}/message`, { method: 'POST', body: JSON.stringify({ text }) });
        showBanner(`Nachricht an Raum ${roomId} gesendet.`);
      } else {
        const res = await fetchJson(`/users/${userId}/ban`, {
          method: 'POST',
          body: JSON.stringify({
            banned: true,
            banIp: actionBanIpCheckbox.checked,
            refundElo: Boolean(actionRefundEloCheckbox?.checked),
            reason: actionReasonInput.value.trim(),
            durationHours
          })
        });
        const ipPart = res.bannedIp ? ` (+ IP ${res.bannedIp.ip})` : '';
        const refPart = res.eloRefund && res.eloRefund.gamesRefunded > 0
          ? ` (+ ${res.eloRefund.totalPointsRefunded} Elo erstattet)`
          : '';
        showBanner(`${username}: gesperrt${ipPart}${refPart}.`);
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

  const runBulkAction = async (action) => {
    const ids = Array.from(selectedUserIds);
    if (ids.length === 0) return;
    let reason = '';
    if (action === 'ban') {
      const inp = window.prompt(`Sperrgrund für ${ids.length} Account(s):`, 'Fair-Play-Verstoß');
      if (inp === null) return;
      reason = inp.trim();
    } else if (action === 'delete') {
      if (!window.confirm(`${ids.length} ausgewählte Account(s) unwiderruflich löschen?`)) return;
    } else if (!window.confirm(`${ids.length} ausgewählte Account(s) kicken?`)) {
      return;
    }
    try {
      const res = await fetchJson('/users/bulk', { method: 'POST', body: JSON.stringify({ userIds: ids, action, reason }) });
      selectedUserIds.clear();
      showBanner(`Sammel-Aktion (${action}): ${res.processed} bearbeitet${res.skippedAdmins ? `, ${res.skippedAdmins} Admin(s) übersprungen` : ''}.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  };

  userSelectAll?.addEventListener('change', () => {
    const boxes = Array.from(usersBody.querySelectorAll('input[data-user-select-id]'));
    for (const b of boxes) {
      if (b.disabled) continue;
      b.checked = userSelectAll.checked;
      const uid = Number(b.dataset.userSelectId);
      if (b.checked) selectedUserIds.add(uid);
      else selectedUserIds.delete(uid);
    }
    syncBulkBar();
  });
  bulkKickBtn?.addEventListener('click', () => runBulkAction('kick'));
  bulkBanBtn?.addEventListener('click', () => runBulkAction('ban'));
  bulkDeleteBtn?.addEventListener('click', () => runBulkAction('delete'));

  cleanupInactiveBtn?.addEventListener('click', async () => {
    if (!window.confirm('Alle Nicht-Admin-Accounts mit 0 Partien, die älter als 30 Tage sind, löschen?')) return;
    try {
      const res = await fetchJson('/users/cleanup-inactive', { method: 'POST', body: JSON.stringify({ minAgeDays: 30 }) });
      showBanner(`${res.deletedCount} inaktive Accounts gelöscht.`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  seasonResetBtn?.addEventListener('click', async () => {
    const conf = window.prompt('Achtung: Setzt ALLE Spieler-Elos (Bullet/Blitz/Rapid) auf 1200 zurück! Tippe "RESET" zum Bestätigen:');
    if (conf !== 'RESET') return;
    try {
      const res = await fetchJson('/season-reset', { method: 'POST', body: JSON.stringify({ confirm: 'RESET' }) });
      showBanner(`Saison-Reset abgeschlossen (${res.usersReset} Accounts auf 1200).`);
      await refreshActiveTab();
    } catch (err) {
      showBanner(err.message, true);
    }
  });

  settingsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const res = await fetchJson('/settings', {
        method: 'POST',
        body: JSON.stringify({
          announcement: settingAnnouncement.value.trim(),
          registrationsPaused: settingRegPaused.checked,
          maintenanceMode: settingMaintenance ? settingMaintenance.checked : false,
          globalChatDisabled: settingChatDisabled ? settingChatDisabled.checked : false,
          antiCheatLevel: settingAnticheatLevel ? settingAnticheatLevel.value : 'normal',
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

  usersExportBtn?.addEventListener('click', () => {
    const header = ['ID', 'Benutzername', 'Admin', 'Status', 'Muted', 'Bullet', 'Blitz', 'Rapid', 'Partien', 'Letzte IP', 'Reg IP', 'Flags', 'Warnungen', 'Erstellt'];
    const lines = [header.map(csvCell).join(',')];
    for (const u of lastUserItems) {
      const status = u.banned ? 'Gesperrt' : u.fairplayRestricted ? 'Eingeschränkt' : 'OK';
      lines.push([
        u.id,
        u.username,
        u.isAdmin ? 'Ja' : 'Nein',
        status,
        u.isChatMuted ? 'Ja' : 'Nein',
        u.eloBullet,
        u.eloBlitz,
        u.eloRapid,
        u.gamesPlayed,
        u.lastIp || '',
        u.registeredIp || '',
        u.flagCount || 0,
        u.adminWarningCount || 0,
        u.createdAt || ''
      ].map(csvCell).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schach-benutzer-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showBanner(`${lastUserItems.length} Benutzer als CSV exportiert.`);
  });

  gamesSearchBtn?.addEventListener('click', () => loadGames().catch((e) => showBanner(e.message, true)));
  gamesModeFilter?.addEventListener('change', () => loadGames().catch((e) => showBanner(e.message, true)));
  gamesSearch?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      loadGames().catch((err) => showBanner(err.message, true));
    }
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

  const switchTab = (target) => {
    if (!target || !tabPanels[target]) return;
    activeTab = target;
    tabButtons.forEach((b) => {
      const isCurrent = b.dataset.tab === target;
      b.classList.toggle('is-active', isCurrent);
      b.setAttribute('aria-selected', String(isCurrent));
    });
    for (const [key, panel] of Object.entries(tabPanels)) {
      panel.classList.toggle('is-hidden', key !== target);
    }
    refreshActiveTab();
  };

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  const closeCmdModal = () => {
    if (cmdModal) cmdModal.classList.add('is-hidden');
    if (cmdTimer) {
      clearTimeout(cmdTimer);
      cmdTimer = null;
    }
  };

  const renderCmdItems = (items) => {
    if (!cmdResults) return;
    if (!items.length) {
      cmdResults.replaceChildren(el('li', { className: 'muted cmd-empty', text: 'Keine Treffer.' }));
      return;
    }
    cmdResults.replaceChildren(
      ...items.map((item) =>
        el('li', {}, [
          el('button', {
            type: 'button',
            className: 'cmd-item-btn',
            onClick: () => {
              closeCmdModal();
              item.run();
            }
          }, [
            el('span', { text: item.label }),
            el('span', { className: 'cmd-tag', text: item.tag })
          ])
        ])
      )
    );
  };

  const buildBaseCommands = () => {
    const cmds = [
      { label: 'Übersicht & Live-Räume', tag: 'Tab', run: () => switchTab('overview') },
      { label: 'Fair-Play & Anti-Cheat', tag: 'Tab', run: () => switchTab('fairplay') },
      { label: 'Benutzerverwaltung', tag: 'Tab', run: () => switchTab('users') },
      { label: 'Partien-Archiv', tag: 'Tab', run: () => switchTab('games') },
      { label: 'IP-Bans & Whitelist', tag: 'Tab', run: () => switchTab('ipbans') },
      { label: 'Einstellungen', tag: 'Tab', run: () => switchTab('settings') },
      { label: 'Audit-Log', tag: 'Tab', run: () => switchTab('audit') },
      {
        label: 'Wartungsmodus umschalten',
        tag: 'Aktion',
        run: async () => {
          try {
            const cur = await fetchJson('/settings');
            const next = !cur.maintenanceMode;
            await fetchJson('/settings', { method: 'POST', body: JSON.stringify({ maintenanceMode: next }) });
            showBanner(`Wartungsmodus ${next ? 'aktiviert' : 'deaktiviert'}.`);
            await refreshActiveTab();
          } catch (err) {
            showBanner(err.message, true);
          }
        }
      },
      {
        label: 'Globalen Chat umschalten',
        tag: 'Aktion',
        run: async () => {
          try {
            const cur = await fetchJson('/settings');
            const next = !cur.globalChatDisabled;
            await fetchJson('/settings', { method: 'POST', body: JSON.stringify({ globalChatDisabled: next }) });
            showBanner(`Globaler Chat ${next ? 'deaktiviert' : 'aktiviert'}.`);
            await refreshActiveTab();
          } catch (err) {
            showBanner(err.message, true);
          }
        }
      },
      {
        label: 'Leere Accounts (>30T) aufräumen',
        tag: 'Aktion',
        run: () => cleanupInactiveBtn?.click()
      },
      { label: 'Jetzt aktualisieren', tag: 'Aktion', run: () => refreshActiveTab() }
    ];
    if (currentRole === 'owner' && backupDownloadBtn && !backupDownloadBtn.classList.contains('is-hidden')) {
      cmds.push({
        label: 'Datenbank-Backup (.sqlite) herunterladen',
        tag: 'Backup',
        run: () => backupDownloadBtn.click()
      });
    }
    return cmds;
  };

  const openCmdModal = () => {
    if (!cmdModal || !cmdInput || dashboardView.classList.contains('is-hidden')) return;
    cmdInput.value = '';
    renderCmdItems(buildBaseCommands());
    cmdModal.classList.remove('is-hidden');
    setTimeout(() => cmdInput.focus(), 15);
  };

  const updateCmdResults = () => {
    const q = (cmdInput?.value || '').trim();
    const ql = q.toLowerCase();
    const base = buildBaseCommands().filter((c) => !ql || c.label.toLowerCase().includes(ql) || c.tag.toLowerCase().includes(ql));
    renderCmdItems(base);
    if (cmdTimer) clearTimeout(cmdTimer);
    if (q.length < 2) return;
    cmdTimer = setTimeout(async () => {
      try {
        const res = await fetchJson(`/users?q=${encodeURIComponent(q)}`);
        const users = (Array.isArray(res.items) ? res.items : []).slice(0, 6);
        const userCmds = users.map((u) => ({
          label: `${u.username}${u.banned ? ' [Gesperrt]' : u.isAdmin ? ' [ADMIN]' : ''} (ID ${u.id})`,
          tag: 'Spieler',
          run: () => openUserDetail(u.id)
        }));
        if ((cmdInput?.value || '').trim() === q) {
          renderCmdItems([...userCmds, ...base]);
        }
      } catch {}
    }, 180);
  };

  cmdOpenBtn?.addEventListener('click', openCmdModal);
  cmdInput?.addEventListener('input', updateCmdResults);
  cmdModal?.addEventListener('click', (e) => { if (e.target === cmdModal) closeCmdModal(); });

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      if (!dashboardView.classList.contains('is-hidden')) {
        event.preventDefault();
        if (cmdModal && !cmdModal.classList.contains('is-hidden')) closeCmdModal();
        else openCmdModal();
      }
      return;
    }
    if (event.key === 'Escape') {
      if (cmdModal && !cmdModal.classList.contains('is-hidden')) closeCmdModal();
      else if (actionModal && !actionModal.classList.contains('is-hidden')) closeActionModal();
      else if (detailModal && !detailModal.classList.contains('is-hidden')) detailModal.classList.add('is-hidden');
    }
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
