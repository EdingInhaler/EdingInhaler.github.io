(() => {
  function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 3) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    const consumed = lines.join(" ").split(/\s+/).length;
    if (words.length > consumed && lines.length > 0) {
      const last = lines[lines.length - 1];
      lines[lines.length - 1] = last.length > 3 ? `${last.slice(0, -1)}…` : `${last}…`;
    }
    return lines;
  }

  function drawMountainRidge(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = "rgba(23, 30, 26, 0.9)";
    ctx.beginPath();
    ctx.moveTo(0, h);
    const ridge = [
      [0, h - 78], [75, h - 108], [140, h - 84], [225, h - 142],
      [295, h - 98], [360, h - 122], [440, h - 74], [520, h - 156],
      [595, h - 104], [670, h - 134], [755, h - 82], [840, h - 146],
      [915, h - 96], [995, h - 124], [1080, h - 92]
    ];
    for (const [rx, ry] of ridge) ctx.lineTo(rx, ry);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(108, 217, 173, 0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ridge[0][0], ridge[0][1]);
    for (let i = 1; i < ridge.length; i += 1) {
      ctx.lineTo(ridge[i][0], ridge[i][1]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function formatDateAt() {
    try {
      return new Intl.DateTimeFormat("de-AT", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      }).format(new Date());
    } catch (_) {
      return "";
    }
  }

  function renderCanvas(opts = {}) {
    const W = 1080;
    const H = 620;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;

    // Hintergrund: Karwendel-Abend Verlauf
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#111613");
    bg.addColorStop(0.58, "#18211c");
    bg.addColorStop(1, "#1d2621");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Sanfter Schein oben rechts
    const glow = ctx.createRadialGradient(W - 140, 80, 20, W - 140, 80, 420);
    glow.addColorStop(0, "rgba(108, 217, 173, 0.14)");
    glow.addColorStop(1, "rgba(108, 217, 173, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Karwendel-Silhouette am unteren Rand
    drawMountainRidge(ctx, W, H);

    // Tiroler Akzentband oben (8px)
    const barGrad = ctx.createLinearGradient(0, 0, W, 0);
    barGrad.addColorStop(0, "#1d5a43");
    barGrad.addColorStop(0.38, "#6cd9ad");
    barGrad.addColorStop(0.72, "#ebb061");
    barGrad.addColorStop(1, "#d9534f");
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, 0, W, 8);

    // Außenrahmen
    ctx.strokeStyle = "rgba(108, 217, 173, 0.18)";
    ctx.lineWidth = 2;
    drawRoundRect(ctx, 28, 32, W - 56, H - 64, 20);
    ctx.stroke();

    const padX = 72;
    const maxW = W - padX * 2;

    // Header: Wortmarke + Datum
    ctx.font = "700 22px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillStyle = "#ebb061";
    ctx.textBaseline = "top";
    ctx.fillText("terfens.me · 6123 TIROL", padX, 66);

    const dateStr = formatDateAt();
    if (dateStr) {
      ctx.font = "600 20px system-ui, -apple-system, 'Segoe UI', sans-serif";
      ctx.fillStyle = "#9daaa1";
      const dw = ctx.measureText(dateStr).width;
      ctx.fillText(dateStr, W - padX - dw, 68);
    }

    // Trennlinie
    ctx.fillStyle = "rgba(235, 176, 97, 0.28)";
    ctx.fillRect(padX, 108, 96, 3);

    // Kicker
    let y = 138;
    if (opts.kicker) {
      ctx.font = "700 20px system-ui, -apple-system, 'Segoe UI', sans-serif";
      ctx.fillStyle = "#6cd9ad";
      ctx.fillText(String(opts.kicker).toUpperCase(), padX, y);
      y += 38;
    }

    // Titel
    if (opts.title) {
      ctx.font = "700 50px Georgia, 'Times New Roman', serif";
      ctx.fillStyle = "#f5f1e6";
      const titleLines = wrapLines(ctx, opts.title, maxW, 2);
      for (const line of titleLines) {
        ctx.fillText(line, padX, y);
        y += 58;
      }
      y += 6;
    }

    // Großer Score
    if (opts.score) {
      ctx.font = "700 66px Georgia, 'Times New Roman', serif";
      ctx.fillStyle = "#ebb061";
      ctx.fillText(String(opts.score), padX, y);
      y += 84;
    }

    // Emoji-Zeile (z. B. Quiz/Wort/Zeitreise)
    if (opts.emojis) {
      ctx.font = "400 32px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', system-ui, sans-serif";
      ctx.fillStyle = "#f5f1e6";
      const emojiLines = wrapLines(ctx, String(opts.emojis), maxW, 3);
      for (const line of emojiLines) {
        ctx.fillText(line, padX, y);
        y += 42;
      }
      y += 8;
    }

    // Optionale Badge-Pills (z. B. Entdecker-Pass)
    if (Array.isArray(opts.badges) && opts.badges.length > 0) {
      ctx.font = "600 19px system-ui, -apple-system, 'Segoe UI', sans-serif";
      let bx = padX;
      let by = y;
      const bh = 36;
      const gap = 10;
      for (const rawBadge of opts.badges.slice(0, 8)) {
        const label = String(rawBadge);
        const bw = Math.min(maxW, ctx.measureText(label).width + 28);
        if (bx + bw > W - padX) {
          bx = padX;
          by += bh + gap;
          if (by > H - 140) break;
        }
        ctx.fillStyle = "rgba(33, 104, 78, 0.36)";
        ctx.strokeStyle = "rgba(108, 217, 173, 0.45)";
        ctx.lineWidth = 1.5;
        drawRoundRect(ctx, bx, by, bw, bh, 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f5f1e6";
        ctx.fillText(label, bx + 14, by + 8);
        bx += bw + gap;
      }
      y = by + bh + 18;
    }

    // Untertitel / Rang-Text
    if (opts.subtitle && y < H - 102) {
      ctx.font = "500 24px system-ui, -apple-system, 'Segoe UI', sans-serif";
      ctx.fillStyle = "#bcc6be";
      const subLines = wrapLines(ctx, opts.subtitle, maxW, 2);
      for (const line of subLines) {
        if (y > H - 96) break;
        ctx.fillText(line, padX, y);
        y += 32;
      }
    }

    // Footer
    ctx.font = "600 19px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.fillStyle = "#9daaa1";
    const footerText = opts.footer || "terfens.me — Sonnenterrasse im Tiroler Inntal";
    ctx.fillText(footerText, padX, H - 72);

    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve) => {
      if (!canvas || typeof canvas.toBlob !== "function") {
        resolve(null);
        return;
      }
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "terfens-ergebnis.png";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function shareOrDownload(opts = {}) {
    const filename = opts.filename || "terfens-ergebnis.png";
    const canvas = renderCanvas(opts);
    const blob = await canvasToBlob(canvas);
    if (!blob) return "error";

    if (typeof File === "function" && navigator.canShare && typeof navigator.share === "function") {
      try {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: opts.title || "terfens.me",
            text: opts.shareText || `${opts.title || "Ergebnis"} — ${opts.score || ""}`.trim(),
            files: [file]
          });
          return "shared";
        }
      } catch (err) {
        if (err && err.name === "AbortError") {
          return "cancelled";
        }
        // Fallback auf Download
      }
    }

    try {
      triggerDownload(blob, filename);
      return "downloaded";
    } catch (_) {
      return "error";
    }
  }

  window.TerfensShareCard = {
    renderCanvas,
    shareOrDownload
  };
})();
