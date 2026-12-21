import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { ArcadeGameLogoId, VisualThemeMode } from '../utils/gameLogos';
import { GameLogoBanner } from './GameLogoBanner';
import { soundFx } from '../utils/audio';

export type PreviewSceneMode = ArcadeGameLogoId | 'ALL_4_REEL' | 'QUAD_GRID';

interface DrawOptions {
  showTitleBanner?: boolean;
  visualTheme: VisualThemeMode;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function positiveMod(value: number, mod: number): number {
  const safe = Number.isFinite(value) ? value : 0;
  return ((safe % mod) + mod) % mod;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPlayingCard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  options: {
    bg: string;
    border?: string;
    text?: string;
    subtext?: string;
    textColor?: string;
    angle?: number;
    scale?: number;
    faceDown?: boolean;
    ovalAccent?: string;
  }
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (options.angle) ctx.rotate(options.angle);
  const s = options.scale ?? 1;
  if (s !== 1) ctx.scale(s, s);

  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = Math.max(6, w * 0.16);
  ctx.shadowOffsetY = Math.max(3, h * 0.05);

  const r = Math.max(6, w * 0.13);
  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fillStyle = options.faceDown ? '#111827' : options.bg;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(2, w * 0.05);
  ctx.strokeStyle = options.border ?? '#ffffff';
  ctx.stroke();

  if (options.faceDown) {
    drawRoundedRect(ctx, -w * 0.38, -h * 0.38, w * 0.76, h * 0.76, r * 0.65);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(1.5, w * 0.03);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.24, h * 0.18, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else {
    if (options.ovalAccent) {
      ctx.save();
      ctx.rotate(-0.32);
      ctx.fillStyle = options.ovalAccent;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.34, h * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (options.text) {
      ctx.fillStyle = options.textColor ?? '#ffffff';
      ctx.font = `900 ${Math.round(w * 0.42)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(options.text, 0, options.subtext ? -h * 0.05 : 0);

      // Corner rank
      ctx.font = `800 ${Math.round(w * 0.2)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(options.text, -w * 0.4, -h * 0.42);
    }

    if (options.subtext) {
      ctx.fillStyle = options.textColor ?? '#ffffff';
      ctx.font = `800 ${Math.round(w * 0.16)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(options.subtext, 0, h * 0.24);
    }
  }

  ctx.restore();
}

function drawAvatarSeat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  label: string,
  cardsLeft: number,
  isActive: boolean
) {
  ctx.save();
  if (isActive) {
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = r * 0.9;
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.strokeStyle = isActive ? '#fde047' : '#ffffff';
  ctx.stroke();
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(r * 0.85)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 1).toUpperCase(), x, y + 1);

  // Name tag
  const tagW = Math.max(r * 2.5, 44);
  const tagH = Math.max(14, r * 0.72);
  drawRoundedRect(ctx, x - tagW / 2, y + r * 0.65, tagW, tagH, tagH / 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.strokeStyle = isActive ? '#fbbf24' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${Math.round(tagH * 0.58)}px system-ui, sans-serif`;
  ctx.fillText(`${label} (${cardsLeft})`, x, y + r * 0.65 + tagH / 2 + 0.5);
  ctx.restore();
}

function drawLowerThird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  subtitle: string,
  accent: string
) {
  ctx.save();
  const barH = Math.max(36, h * 0.14);
  const grad = ctx.createLinearGradient(x, y + h - barH * 1.4, x, y + h);
  grad.addColorStop(0, 'rgba(2,6,23,0)');
  grad.addColorStop(0.45, 'rgba(2,6,23,0.82)');
  grad.addColorStop(1, 'rgba(2,6,23,0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y + h - barH * 1.4, w, barH * 1.4);

  const padX = Math.max(14, w * 0.03);
  ctx.fillStyle = accent;
  ctx.font = `900 ${Math.round(Math.max(14, h * 0.06))}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(title, x + padX, y + h - Math.max(18, h * 0.055));

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${Math.round(Math.max(10, h * 0.032))}px system-ui, sans-serif`;
  ctx.fillText(subtitle, x + padX, y + h - Math.max(6, h * 0.02));
  ctx.restore();
}

/**
 * 1. COLOR CLASH — Animated Semi-Circle Felt Table with Flying Action Cards
 */
function drawColorClashScene(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tSec: number,
  opts: DrawOptions
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Table background
  const bg = ctx.createRadialGradient(
    x + w * 0.5,
    y + h * 0.48,
    w * 0.05,
    x + w * 0.5,
    y + h * 0.5,
    w * 0.65
  );
  if (opts.visualTheme === 'classic') {
    bg.addColorStop(0, '#1f7a44');
    bg.addColorStop(0.65, '#114728');
    bg.addColorStop(1, '#072213');
  } else {
    bg.addColorStop(0, '#dc2626');
    bg.addColorStop(0.6, '#88131d');
    bg.addColorStop(1, '#3b0712');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Decorative semi-circle table rim
  drawRoundedRect(ctx, x + w * 0.04, y + h * 0.05, w * 0.92, h * 0.88, Math.min(w, h) * 0.14);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = Math.max(2, w * 0.004);
  ctx.stroke();

  // Cycle 4 exciting plays (each 1.4s)
  const plays = [
    { from: 'bottom', bg: '#ef4444', text: '+2', sub: 'RED', colorName: 'RED', colorHex: '#ef4444' },
    { from: 'left', bg: '#eab308', text: '7', sub: 'YELLOW', colorName: 'YELLOW', colorHex: '#facc15' },
    { from: 'top', bg: '#111827', text: '+4', sub: 'WILD', colorName: 'BLUE', colorHex: '#3b82f6' },
    { from: 'right', bg: '#22c55e', text: '↺', sub: 'GREEN', colorName: 'GREEN', colorHex: '#22c55e' },
  ];
  const stepDur = 1.45;
  const totalCycle = plays.length * stepDur;
  const localT = positiveMod(tSec, totalCycle);
  const stepIdx = Math.min(plays.length - 1, Math.floor(localT / stepDur));
  const stepProgress = positiveMod(localT, stepDur) / stepDur;
  const activePlay = plays[stepIdx];
  const prevPlay = plays[(stepIdx + plays.length - 1) % plays.length];

  // Rotating directional arrow ring around center
  ctx.save();
  ctx.translate(x + w * 0.5, y + h * 0.49);
  ctx.rotate(tSec * 0.85 * (stepIdx === 3 ? -1 : 1));
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
  ctx.lineWidth = Math.max(2, w * 0.005);
  ctx.setLineDash([w * 0.03, w * 0.02]);
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.21, h * 0.22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Seated opponents
  const seatR = Math.max(12, Math.min(w, h) * 0.055);
  const seats = {
    left: { x: x + w * 0.15, y: y + h * 0.48 },
    top: { x: x + w * 0.5, y: y + h * 0.16 },
    right: { x: x + w * 0.85, y: y + h * 0.48 },
    bottom: { x: x + w * 0.5, y: y + h * 0.86 },
  };
  drawAvatarSeat(ctx, seats.left.x, seats.left.y, seatR, '#ec4899', 'Mia', 4, activePlay.from === 'left');
  drawAvatarSeat(ctx, seats.top.x, seats.top.y, seatR, '#38bdf8', 'Noah', 2, activePlay.from === 'top');
  drawAvatarSeat(ctx, seats.right.x, seats.right.y, seatR, '#a855f7', 'Emma', 5, activePlay.from === 'right');

  // Center Draw Pile + Discard Pile
  const cardW = Math.min(w * 0.125, h * 0.22);
  const cardH = cardW * 1.42;
  const drawX = x + w * 0.41;
  const discardX = x + w * 0.58;
  const pileY = y + h * 0.49;

  drawPlayingCard(ctx, drawX, pileY, cardW, cardH, { bg: '#111827', faceDown: true, border: '#fbbf24' });
  const shownDiscard = stepProgress > 0.48 ? activePlay : prevPlay;
  drawPlayingCard(ctx, discardX, pileY, cardW, cardH, {
    bg: shownDiscard.bg,
    text: shownDiscard.text,
    subtext: shownDiscard.sub,
    ovalAccent: 'rgba(255,255,255,0.2)',
    angle: 0.04,
  });

  // Bottom player fanned hand
  const handCards = [
    { bg: '#ef4444', text: '+2' },
    { bg: '#3b82f6', text: '9' },
    { bg: '#22c55e', text: '4' },
    { bg: '#eab308', text: '⊘' },
    { bg: '#111827', text: 'W' },
  ];
  handCards.forEach((hc, idx) => {
    const offset = (idx - 2) * (cardW * 0.68);
    const lift = idx === 2 && activePlay.from === 'bottom' ? -h * 0.03 : 0;
    drawPlayingCard(ctx, x + w * 0.5 + offset, y + h * 0.85 + lift, cardW * 0.8, cardH * 0.8, {
      bg: hc.bg,
      text: hc.text,
      angle: (idx - 2) * 0.09,
      ovalAccent: 'rgba(255,255,255,0.18)',
    });
  });

  // Flying Card Animation (0 -> 0.48 smooth ease-out flight with arc & mid-flight scale)
  if (stepProgress < 0.52) {
    const flightP = easeOutCubic(stepProgress / 0.48);
    const origin = seats[activePlay.from as keyof typeof seats];
    const cx = origin.x + (discardX - origin.x) * flightP;
    const cy =
      origin.y + (pileY - origin.y) * flightP - Math.sin(flightP * Math.PI) * h * 0.1;
    const scale = 1 + Math.sin(flightP * Math.PI) * 0.16;
    drawPlayingCard(ctx, cx, cy, cardW, cardH, {
      bg: activePlay.bg,
      text: activePlay.text,
      subtext: activePlay.sub,
      ovalAccent: 'rgba(255,255,255,0.2)',
      faceDown: activePlay.from !== 'bottom' && flightP < 0.45,
      scale,
      angle: (1 - flightP) * 0.25,
    });
  }

  // Active color chip top-left
  const badgeH = Math.max(20, h * 0.075);
  const badgeW = Math.max(82, w * 0.17);
  drawRoundedRect(ctx, x + w * 0.06, y + h * 0.08, badgeW, badgeH, badgeH / 2);
  ctx.fillStyle = 'rgba(2,6,23,0.86)';
  ctx.fill();
  ctx.strokeStyle = activePlay.colorHex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = activePlay.colorHex;
  ctx.font = `900 ${Math.round(badgeH * 0.52)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`COLOR: ${activePlay.colorName}`, x + w * 0.06 + badgeW / 2, y + h * 0.08 + badgeH / 2);

  // "LAST CALL!" pop flash during Noah's Wild +4 play
  if (stepIdx === 2 && stepProgress > 0.48 && stepProgress < 0.92) {
    const popScale = 0.88 + Math.sin(((stepProgress - 0.48) / 0.44) * Math.PI) * 0.18;
    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.34);
    ctx.scale(popScale, popScale);
    drawRoundedRect(ctx, -w * 0.14, -h * 0.055, w * 0.28, h * 0.11, 14);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(h * 0.055)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WILD +4 CLASH!', 0, 1);
    ctx.restore();
  }

  if (opts.showTitleBanner) {
    drawLowerThird(
      ctx,
      x,
      y,
      w,
      h,
      '01. COLOR CLASH',
      '2–10 Players · Action Cards · Local Wi-Fi & Online',
      '#fbbf24'
    );
  }
  ctx.restore();
}

/**
 * 2. STAY ALIVE — Running Total to 21 + Bombs, Wilds & A-L-I-V-E Lives
 */
function drawStayAliveScene(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tSec: number,
  opts: DrawOptions
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const bg = ctx.createRadialGradient(
    x + w * 0.5,
    y + h * 0.5,
    w * 0.05,
    x + w * 0.5,
    y + h * 0.5,
    w * 0.65
  );
  bg.addColorStop(0, opts.visualTheme === 'classic' ? '#14532d' : '#1e293b');
  bg.addColorStop(0.65, opts.visualTheme === 'classic' ? '#09341d' : '#0f172a');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  const steps = [
    { from: 'bottom', label: '+6', bg: '#2563eb', total: 14, danger: false },
    { from: 'left', label: '+5', bg: '#059669', total: 19, danger: true },
    { from: 'top', label: '=21', bg: '#f59e0b', total: 21, danger: true },
    { from: 'right', label: 'BOMB', bg: '#dc2626', total: 0, danger: false },
  ];
  const stepDur = 1.45;
  const localT = positiveMod(tSec, steps.length * stepDur);
  const idx = Math.min(steps.length - 1, Math.floor(localT / stepDur));
  const prog = positiveMod(localT, stepDur) / stepDur;
  const cur = steps[idx];
  const prev = steps[(idx + steps.length - 1) % steps.length];
  const shownTotal = prog > 0.45 ? cur.total : prev.total;

  // Dashed circular arena ring
  ctx.save();
  ctx.strokeStyle = shownTotal >= 19 ? 'rgba(248,113,113,0.65)' : 'rgba(52,211,153,0.4)';
  ctx.lineWidth = Math.max(2, w * 0.005);
  ctx.setLineDash([w * 0.025, w * 0.015]);
  drawRoundedRect(ctx, x + w * 0.05, y + h * 0.07, w * 0.9, h * 0.85, h * 0.16);
  ctx.stroke();
  ctx.restore();

  // Central Running Total Core
  const centerX = x + w * 0.5;
  const centerY = y + h * 0.48;
  const dialR = Math.min(w, h) * 0.16;
  const pulse = shownTotal >= 19 ? 1 + Math.sin(tSec * 12) * 0.04 : 1;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.arc(0, 0, dialR, 0, Math.PI * 2);
  ctx.fillStyle = shownTotal >= 21 ? '#991b1b' : shownTotal >= 19 ? '#92400e' : '#064e3b';
  ctx.fill();
  ctx.lineWidth = Math.max(3, dialR * 0.11);
  ctx.strokeStyle = shownTotal >= 19 ? '#f87171' : '#34d399';
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `800 ${Math.round(dialR * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TOTAL / 21', 0, -dialR * 0.42);

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(dialR * 0.92)}px system-ui, sans-serif`;
  ctx.fillText(`${shownTotal}`, 0, dialR * 0.14);
  ctx.restore();

  // Opponent seats
  const seatR = Math.max(12, Math.min(w, h) * 0.052);
  const seats = {
    left: { x: x + w * 0.15, y: y + h * 0.48 },
    top: { x: x + w * 0.5, y: y + h * 0.16 },
    right: { x: x + w * 0.85, y: y + h * 0.48 },
    bottom: { x: x + w * 0.5, y: y + h * 0.85 },
  };
  drawAvatarSeat(ctx, seats.left.x, seats.left.y, seatR, '#0ea5e9', 'Viper', 7, cur.from === 'left');
  drawAvatarSeat(ctx, seats.top.x, seats.top.y, seatR, '#f59e0b', 'Nova', 5, cur.from === 'top');
  drawAvatarSeat(ctx, seats.right.x, seats.right.y, seatR, '#f43f5e', 'Blaze', 6, cur.from === 'right');

  // A-L-I-V-E life tiles at bottom
  const letters = ['A', 'L', 'I', 'V', 'E'];
  const tileW = Math.max(20, w * 0.044);
  const tileH = tileW * 1.15;
  const startX = centerX - (letters.length * (tileW + 5)) / 2;
  letters.forEach((ch, i) => {
    const alive = i < (idx === 3 && prog > 0.45 ? 4 : 5);
    drawRoundedRect(ctx, startX + i * (tileW + 5), y + h * 0.77, tileW, tileH, 6);
    ctx.fillStyle = alive ? '#a3e635' : '#1e293b';
    ctx.fill();
    ctx.strokeStyle = alive ? '#020617' : '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = alive ? '#020617' : '#ef4444';
    ctx.font = `900 ${Math.round(tileW * 0.58)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(alive ? ch : '✕', startX + i * (tileW + 5) + tileW / 2, y + h * 0.77 + tileH / 2 + 1);
  });

  // Flying Card to Center
  const cardW = Math.min(w * 0.115, h * 0.2);
  const cardH = cardW * 1.4;
  if (prog < 0.5) {
    const fp = easeOutCubic(prog / 0.46);
    const origin = seats[cur.from as keyof typeof seats];
    const targetX = centerX + dialR * 1.15;
    const cx = origin.x + (targetX - origin.x) * fp;
    const cy = origin.y + (centerY - origin.y) * fp - Math.sin(fp * Math.PI) * h * 0.09;
    drawPlayingCard(ctx, cx, cy, cardW, cardH, {
      bg: cur.bg,
      text: cur.label,
      scale: 1 + Math.sin(fp * Math.PI) * 0.16,
      faceDown: cur.from !== 'bottom' && fp < 0.42,
    });
  } else {
    drawPlayingCard(ctx, centerX + dialR * 1.15, centerY, cardW, cardH, {
      bg: cur.bg,
      text: cur.label,
      angle: 0.06,
    });
  }

  if (opts.showTitleBanner) {
    drawLowerThird(
      ctx,
      x,
      y,
      w,
      h,
      '02. STAY ALIVE',
      'Stay Under 21 · Bombs & Wilds · 2v2 Teams & Online',
      '#a3e635'
    );
  }
  ctx.restore();
}

/**
 * 3. 5-IN-A-ROW — 10x10 Board Grid, Flying Card & Glowing 5-Chip Victory Line
 */
function drawFiveInARowScene(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tSec: number,
  opts: DrawOptions
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, '#0f5132');
  bg.addColorStop(1, '#052e16');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Miniature 10x10 Board on Left/Center
  const boardSize = Math.min(w * 0.62, h * 0.8);
  const bx = x + w * 0.1;
  const by = y + (h - boardSize) * 0.44;
  const cell = boardSize / 10;

  drawRoundedRect(ctx, bx - 6, by - 6, boardSize + 12, boardSize + 12, 10);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const blueLine = [
    [2, 2],
    [3, 3],
    [4, 4],
    [5, 5],
    [6, 6],
  ];
  const redChips = [
    [2, 5],
    [3, 5],
    [4, 5],
    [6, 3],
    [7, 4],
  ];

  const cycleDur = 5.2;
  const localT = positiveMod(tSec, cycleDur);
  const placedCount = Math.max(1, Math.min(5, Math.floor(localT / 0.85) + 1));
  const stepFrac = positiveMod(localT, 0.85) / 0.85;

  // Draw 10x10 grid cells
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const cx = bx + c * cell;
      const cy = by + r * cell;
      const isCorner = (r === 0 || r === 9) && (c === 0 || c === 9);
      ctx.fillStyle = isCorner ? '#f59e0b' : (r + c) % 2 === 0 ? '#f8fafc' : '#e2e8f0';
      ctx.fillRect(cx + 0.8, cy + 0.8, cell - 1.6, cell - 1.6);
    }
  }

  // Draw static red opponent chips
  redChips.forEach(([r, c]) => {
    ctx.beginPath();
    ctx.arc(bx + (c + 0.5) * cell, by + (r + 0.5) * cell, cell * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Draw blue sequence chips progressively
  blueLine.forEach(([r, c], i) => {
    if (i < placedCount - 1 || (i === placedCount - 1 && stepFrac > 0.42)) {
      ctx.beginPath();
      ctx.arc(bx + (c + 0.5) * cell, by + (r + 0.5) * cell, cell * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      ctx.strokeStyle = placedCount === 5 && localT > 3.8 ? '#fde047' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });

  // Glowing 5-in-a-Row Victory Laser Line
  if (placedCount === 5 && localT > 3.8) {
    const glowAlpha = 0.65 + Math.sin(tSec * 14) * 0.35;
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${glowAlpha})`;
    ctx.lineWidth = Math.max(4, cell * 0.25);
    ctx.lineCap = 'round';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(bx + 2.5 * cell, by + 2.5 * cell);
    ctx.lineTo(bx + 6.5 * cell, by + 6.5 * cell);
    ctx.stroke();
    ctx.restore();
  }

  // Right Hand Cards Panel + Flying Card to current diagonal cell
  const panelX = bx + boardSize + w * 0.05;
  const cardW = Math.min(w * 0.11, h * 0.19);
  const cardH = cardW * 1.38;
  const sampleCards = [
    { text: 'A♠', color: '#0f172a' },
    { text: 'K♥', color: '#dc2626' },
    { text: 'J♦', color: '#059669' },
  ];
  sampleCards.forEach((sc, idx) => {
    drawPlayingCard(ctx, panelX + cardW * 0.7, by + cardH * 0.65 + idx * (cardH * 0.72), cardW, cardH, {
      bg: '#fffbeb',
      border: '#0f172a',
      text: sc.text,
      textColor: sc.color,
    });
  });

  if (placedCount <= 5 && stepFrac < 0.48 && localT < 4.2) {
    const [tr, tc] = blueLine[Math.min(4, placedCount - 1)];
    const fp = easeOutCubic(stepFrac / 0.44);
    const fx = panelX + cardW * 0.7;
    const fy = by + cardH * 1.35;
    const tx = bx + (tc + 0.5) * cell;
    const ty = by + (tr + 0.5) * cell;
    drawPlayingCard(
      ctx,
      fx + (tx - fx) * fp,
      fy + (ty - fy) * fp - Math.sin(fp * Math.PI) * h * 0.08,
      cardW * 0.85,
      cardH * 0.85,
      {
        bg: '#ffffff',
        border: '#2563eb',
        text: placedCount === 5 ? 'J♣' : '10♠',
        textColor: placedCount === 5 ? '#059669' : '#0f172a',
        scale: 1 + Math.sin(fp * Math.PI) * 0.16,
      }
    );
  }

  if (opts.showTitleBanner) {
    drawLowerThird(
      ctx,
      x,
      y,
      w,
      h,
      '03. 5-IN-A-ROW',
      '10×10 Card Strategy · Two-Eyed Wilds · 2v2 Teams',
      '#fbbf24'
    );
  }
  ctx.restore();
}

/**
 * 4. DONKEY CLASH — Ace of Spades Lead & Dramatic Cutting Card Strike
 */
function drawDonkeyScene(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tSec: number,
  opts: DrawOptions
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const bg = ctx.createRadialGradient(
    x + w * 0.5,
    y + h * 0.45,
    w * 0.05,
    x + w * 0.5,
    y + h * 0.5,
    w * 0.65
  );
  bg.addColorStop(0, opts.visualTheme === 'classic' ? '#1e293b' : '#4c1d95');
  bg.addColorStop(0.65, opts.visualTheme === 'classic' ? '#0f172a' : '#1e1042');
  bg.addColorStop(1, '#070312');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Curved purple-gold trick table
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, y + h * 0.52, w * 0.36, h * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = Math.max(2.5, w * 0.005);
  ctx.stroke();

  const seatR = Math.max(12, Math.min(w, h) * 0.052);
  const seats = {
    left: { x: x + w * 0.16, y: y + h * 0.48 },
    top: { x: x + w * 0.5, y: y + h * 0.16 },
    right: { x: x + w * 0.84, y: y + h * 0.48 },
    bottom: { x: x + w * 0.5, y: y + h * 0.84 },
  };

  const trickCards = [
    { from: 'bottom', text: 'A♠', color: '#0f172a', slotX: x + w * 0.38, slotY: y + h * 0.5, cut: false },
    { from: 'left', text: 'K♠', color: '#0f172a', slotX: x + w * 0.47, slotY: y + h * 0.47, cut: false },
    { from: 'top', text: '9♠', color: '#0f172a', slotX: x + w * 0.56, slotY: y + h * 0.5, cut: false },
    { from: 'right', text: '7♥', color: '#dc2626', slotX: x + w * 0.65, slotY: y + h * 0.48, cut: true },
  ];

  const stepDur = 1.25;
  const localT = positiveMod(tSec, trickCards.length * stepDur + 0.9);
  const activeStep = Math.max(0, Math.min(trickCards.length - 1, Math.floor(localT / stepDur)));
  const stepProg = Math.max(0, Math.min(1, (localT - activeStep * stepDur) / stepDur));

  drawAvatarSeat(ctx, seats.left.x, seats.left.y, seatR, '#38bdf8', 'Leo', 8, activeStep === 1);
  drawAvatarSeat(ctx, seats.top.x, seats.top.y, seatR, '#a855f7', 'Zara', 6, activeStep === 2);
  drawAvatarSeat(ctx, seats.right.x, seats.right.y, seatR, '#f43f5e', 'Kai', 5, activeStep === 3);

  const cardW = Math.min(w * 0.11, h * 0.2);
  const cardH = cardW * 1.4;

  // Draw settled trick cards
  trickCards.forEach((tc, idx) => {
    if (idx < activeStep || (idx === activeStep && stepProg >= 0.48)) {
      drawPlayingCard(ctx, tc.slotX, tc.slotY, cardW, cardH, {
        bg: '#ffffff',
        border: tc.cut ? '#ef4444' : '#0f172a',
        text: tc.text,
        textColor: tc.color,
        angle: (idx - 1.5) * 0.08,
      });
    }
  });

  // Flying card for active step
  if (stepProg < 0.48) {
    const tc = trickCards[activeStep];
    const origin = seats[tc.from as keyof typeof seats];
    const fp = easeOutCubic(stepProg / 0.46);
    drawPlayingCard(
      ctx,
      origin.x + (tc.slotX - origin.x) * fp,
      origin.y + (tc.slotY - origin.y) * fp - Math.sin(fp * Math.PI) * h * 0.1,
      cardW,
      cardH,
      {
        bg: '#ffffff',
        border: tc.cut ? '#ef4444' : '#0f172a',
        text: tc.text,
        textColor: tc.color,
        faceDown: tc.from !== 'bottom' && fp < 0.42,
        scale: 1 + Math.sin(fp * Math.PI) * 0.16,
      }
    );
  }

  // Cutting Card Banner Flash on 7♥ strike
  if (activeStep === 3 && stepProg > 0.46) {
    ctx.save();
    drawRoundedRect(ctx, x + w * 0.3, y + h * 0.67, w * 0.4, h * 0.11, 14);
    ctx.fillStyle = '#be123c';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(h * 0.048)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡ CUTTING CARD! +4 PICKUP', x + w * 0.5, y + h * 0.67 + h * 0.055);
    ctx.restore();
  }

  if (opts.showTitleBanner) {
    drawLowerThird(
      ctx,
      x,
      y,
      w,
      h,
      '04. DONKEY CLASH',
      '52-Card Trick & Cutting Card Shedding · 3–6 Players',
      '#c084fc'
    );
  }
  ctx.restore();
}

/**
 * Shared frame renderer used by both the live hover-preview cards AND the legacy 1280×720 Exporter!
 */
export function renderGamePreviewFrame(
  ctx: CanvasRenderingContext2D,
  scene: PreviewSceneMode,
  width: number,
  height: number,
  timeSec: number,
  options: DrawOptions
) {
  const safeTime = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;

  if (scene === 'COLOR_CLASH') {
    drawColorClashScene(ctx, 0, 0, width, height, safeTime, options);
    return;
  }
  if (scene === 'STAY_ALIVE') {
    drawStayAliveScene(ctx, 0, 0, width, height, safeTime, options);
    return;
  }
  if (scene === 'FIVE_IN_A_ROW') {
    drawFiveInARowScene(ctx, 0, 0, width, height, safeTime, options);
    return;
  }
  if (scene === 'DONKEY') {
    drawDonkeyScene(ctx, 0, 0, width, height, safeTime, options);
    return;
  }

  if (scene === 'ALL_4_REEL') {
    const order: ArcadeGameLogoId[] = ['COLOR_CLASH', 'STAY_ALIVE', 'FIVE_IN_A_ROW', 'DONKEY'];
    const segDur = 2.0; // 8 seconds full 4-game showcase reel
    const idx = Math.min(
      order.length - 1,
      Math.floor(positiveMod(safeTime, order.length * segDur) / segDur)
    );
    renderGamePreviewFrame(ctx, order[idx], width, height, safeTime, {
      ...options,
      showTitleBanner: true,
    });
    return;
  }

  // QUAD_GRID: Live 2x2 simultaneous showcase of all 4 games (great for 4-in-1 cover thumbnail!)
  const hw = width / 2;
  const hh = height / 2;
  drawColorClashScene(ctx, 0, 0, hw, hh, safeTime, { ...options, showTitleBanner: false });
  drawStayAliveScene(ctx, hw, 0, hw, hh, safeTime + 0.6, { ...options, showTitleBanner: false });
  drawFiveInARowScene(ctx, 0, hh, hw, hh, safeTime + 1.2, { ...options, showTitleBanner: false });
  drawDonkeyScene(ctx, hw, hh, hw, hh, safeTime + 1.8, { ...options, showTitleBanner: false });

  // Crisp dividers
  ctx.save();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(3, width * 0.004);
  ctx.beginPath();
  ctx.moveTo(hw, 0);
  ctx.lineTo(hw, height);
  ctx.moveTo(0, hh);
  ctx.lineTo(width, hh);
  ctx.stroke();

  if (options.showTitleBanner) {
    // Centered Hero Card Arcade emblem badge
    const pillW = width * 0.52;
    const pillH = height * 0.2;
    drawRoundedRect(ctx, hw - pillW / 2, hh - pillH / 2, pillW, pillH, pillH * 0.26);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(4, width * 0.005);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = `900 ${Math.round(pillH * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HERO CARD ARCADE', hw, hh - pillH * 0.1);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${Math.round(pillH * 0.21)}px system-ui, sans-serif`;
    ctx.fillText('4-IN-1 CARD GAMES · SOLO AI · WI-FI · ONLINE', hw, hh + pillH * 0.24);
  }
  ctx.restore();
}

/**
 * Interactive Game Thumbnail with Animated Gameplay Hover-Preview (desktop hover + mobile Preview toggle).
 */
export const GameThumbnailPreview: React.FC<{
  game: ArcadeGameLogoId;
  visualTheme: VisualThemeMode;
  alt: string;
}> = ({ game, visualTheme, alt }) => {
  const [isHovered, setIsHovered] = useState(false);
  const [pinnedPreview, setPinnedPreview] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isAnimating = isHovered || pinnedPreview;

  useEffect(() => {
    if (!isAnimating) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const elapsedSec = Math.max(0, (now - start) / 1000);
      renderGamePreviewFrame(ctx, game, canvas.width, canvas.height, elapsedSec, {
        visualTheme,
        showTitleBanner: false,
      });
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isAnimating, game, visualTheme]);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative w-full aspect-[16/9] overflow-hidden"
    >
      {/* Static Artwork Thumbnail */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          isAnimating ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <GameLogoBanner
          game={game}
          visualTheme={visualTheme}
          alt={alt}
          className="w-full h-full"
        />
      </div>

      {/* Live Animated Gameplay Canvas Layer (fades in smoothly on hover or Preview toggle) */}
      <canvas
        ref={canvasRef}
        width={640}
        height={360}
        aria-label={`${alt} live gameplay preview`}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 pointer-events-none ${
          isAnimating ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Top-Right Compact Control: Preview Toggle (mobile-friendly) */}
      <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            soundFx.playButton();
            setPinnedPreview(prev => !prev);
          }}
          title={pinnedPreview ? 'Show cover artwork' : 'Play animated gameplay preview'}
          className={`px-2 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 border backdrop-blur-sm transition cursor-pointer ${
            isAnimating
              ? 'bg-amber-400 text-slate-950 border-white shadow'
              : 'bg-slate-950/80 hover:bg-slate-900 text-slate-100 border-white/25'
          }`}
        >
          {isAnimating ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          <span>{isAnimating ? 'Live Preview' : 'Preview'}</span>
        </button>
      </div>
    </div>
  );
};
