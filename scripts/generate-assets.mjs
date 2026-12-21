#!/usr/bin/env node
/**
 * Minimal Apple Liquid Glass SVG Generator
 * - Transparent SVG canvases (zero background fills)
 * - ZERO <linearGradient> or <radialGradient> anywhere
 * - Subtle optical Liquid Glass via pure translucency, neutral hairline rims,
 *   and crisp top-edge specular highlights
 * - Authentic official brand SVG logos via ./brand-icons.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderBrandIcon } from './brand-icons.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');

const FONT_SANS =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO =
  "'SF Mono', ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Cross-OS proportional text width estimator (macOS SF Pro, Windows Segoe UI,
 * Linux Liberation/DejaVu/Roboto) with conservative 1.07x safety buffer.
 */
function estimateTextWidth(text, fontSize, { mono = false, weight = 500, letterSpacingEm = 0 } = {}) {
  if (mono) {
    return Math.ceil(text.length * fontSize * (0.60 + letterSpacingEm) * 1.06);
  }
  const weightScale = weight >= 600 ? 1.04 : 1.0;
  let units = 0;
  for (const ch of text) {
    if ("ilI1|!.,:; '`·".includes(ch)) units += 0.29;
    else if ('fjrt()-/'.includes(ch)) units += 0.37;
    else if ('mwMW'.includes(ch)) units += 0.85;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else if (ch >= '0' && ch <= '9') units += 0.57;
    else units += 0.53;
  }
  const tracking = Math.max(0, text.length - 1) * letterSpacingEm;
  return Math.ceil((units * weightScale + tracking) * fontSize * 1.07);
}

function writeSvg(filename, svgContent) {
  // Enforce zero gradients strictly
  if (/<(linear|radial)Gradient\b/i.test(svgContent)) {
    throw new Error(`Gradient element detected in ${filename} — gradients are disallowed!`);
  }
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  const target = path.join(ASSETS_DIR, filename);
  fs.writeFileSync(target, svgContent.trim() + '\n', 'utf8');
  return target;
}

// ---------------------------------------------------------------------------
// Theme Tokens (Pure Neutral Transparent Liquid Glass — ZERO Gradients)
// ---------------------------------------------------------------------------

const THEMES = {
  dark: {
    // Translucent glass surface over GitHub #0d1117
    glassFill: '#ffffff',
    glassFillOp: 0.038,
    glassBorder: '#ffffff',
    glassBorderOp: 0.115,
    glassTopSpec: '#ffffff',
    glassTopSpecOp: 0.24,
    glassInnerBevelOp: 0,

    // Pill glass surface (slightly brighter step for tactile clarity)
    pillFill: '#ffffff',
    pillFillOp: 0.045,
    pillBorder: '#ffffff',
    pillBorderOp: 0.11,
    pillTopSpec: '#ffffff',
    pillTopSpecOp: 0.22,

    // Neutral shadow
    shadowColor: '#000000',
    shadowOp: 0.24,

    // Typography
    textPrimary: '#f0f6fc',
    textSecondary: '#8b949e',
    textMuted: '#6e7681',
    textEyebrow: '#7d8590',
    divider: '#ffffff',
    dividerOp: 0.075,

    // Subtle semantic accents
    emerald: '#3fb950',
    emeraldText: '#56d364',
    arrowColor: '#6e7681',
  },

  light: {
    // Subtle frosted crystal tint over GitHub #ffffff
    glassFill: '#f1f5f9',
    glassFillOp: 0.50,
    glassBorder: '#0f172a',
    glassBorderOp: 0.095,
    glassTopSpec: '#ffffff',
    glassTopSpecOp: 0.96,
    glassInnerBevelOp: 0.72,

    // Pill glass surface
    pillFill: '#f8fafc',
    pillFillOp: 0.78,
    pillBorder: '#0f172a',
    pillBorderOp: 0.095,
    pillTopSpec: '#ffffff',
    pillTopSpecOp: 0.98,

    // Whisper-soft neutral elevation shadow
    shadowColor: '#0f172a',
    shadowOp: 0.05,

    // Typography
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    textMuted: '#64748b',
    textEyebrow: '#64748b',
    divider: '#0f172a',
    dividerOp: 0.075,

    // Subtle semantic accents
    emerald: '#10b981',
    emeraldText: '#059669',
    arrowColor: '#94a3b8',
  },
};

// ---------------------------------------------------------------------------
// Shared Gradient-Free Liquid Glass Surface Helper
// ---------------------------------------------------------------------------

function glassShadowFilter(id, mode, { dy = 2, blur = 3 } = {}) {
  const t = THEMES[mode];
  return `<filter id="${id}" x="-6%" y="-14%" width="112%" height="138%">
      <feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="${t.shadowColor}" flood-opacity="${t.shadowOp}" />
    </filter>`;
}

/**
 * Draws a subtle, transparent, gradient-free Liquid Glass surface:
 * 1) Translucent glass fill + subtle neutral shadow
 * 2) Optional light-mode inner white optical bevel
 * 3) Crisp neutral hairline outer rim
 * 4) Delicate top-edge specular highlight line (inset by corner radius)
 */
function glassRect({ mode, x, y, w, h, rx, filterId = null, pill = false }) {
  const t = THEMES[mode];
  const isLight = mode === 'light';
  const fill = pill ? t.pillFill : t.glassFill;
  const fillOp = pill ? t.pillFillOp : t.glassFillOp;
  const border = pill ? t.pillBorder : t.glassBorder;
  const borderOp = pill ? t.pillBorderOp : t.glassBorderOp;
  const topSpec = pill ? t.pillTopSpec : t.glassTopSpec;
  const topSpecOp = pill ? t.pillTopSpecOp : t.glassTopSpecOp;

  const filterAttr = filterId ? ` filter="url(#${filterId})"` : '';
  const specInset = Math.min(rx, Math.round(w * 0.25));
  const specY = isLight ? y + 1.4 : y + 1.0;

  return `
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" fill-opacity="${fillOp}"${filterAttr} />
  ${
    isLight && !pill
      ? `<rect x="${x + 1.25}" y="${y + 1.25}" width="${w - 2.5}" height="${h - 2.5}" rx="${Math.max(1, rx - 1.25)}" fill="none" stroke="#ffffff" stroke-opacity="${t.glassInnerBevelOp}" stroke-width="1" />`
      : ''
  }
  <rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="${rx - 0.5}" fill="none" stroke="${border}" stroke-opacity="${borderOp}" stroke-width="1" />
  <line x1="${x + specInset}" y1="${specY}" x2="${x + w - specInset}" y2="${specY}" stroke="${topSpec}" stroke-opacity="${topSpecOp}" stroke-width="0.9" stroke-linecap="round" />`;
}

// ---------------------------------------------------------------------------
// 1. Minimal Transparent Typographic Header (820 x 66) — NO card, NO graphic
// ---------------------------------------------------------------------------

function generateHeader(mode) {
  const t = THEMES[mode];
  const W = 820;
  const H = 66;

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Emayan Vadivel — Cloud &amp; DevOps Engineer, Software Engineer at Government of Nova Scotia">
  <text x="4" y="30" fill="${t.textPrimary}" font-family="${FONT_SANS}" font-size="28" font-weight="700" letter-spacing="-0.03em">Emayan Vadivel</text>
  <text x="${W - 4}" y="28" text-anchor="end" fill="${t.textMuted}" font-family="${FONT_SANS}" font-size="12.5" font-weight="500" letter-spacing="-0.005em">Cloud &amp; DevOps Engineer · Software Engineer</text>
  <circle cx="9" cy="50" r="3.2" fill="${t.emerald}" />
  <text x="19" y="54" fill="${t.textSecondary}" font-family="${FONT_SANS}" font-size="13.5" font-weight="400" letter-spacing="-0.005em">DevOps Engineer · Government of Nova Scotia · Canada</text>
</svg>
`;
}

// ---------------------------------------------------------------------------
// 2. Compact Experience Liquid Glass Card (820 x 154)
// ---------------------------------------------------------------------------

function generateExperience(mode) {
  const t = THEMES[mode];
  const W = 820;
  const H = 154;
  const cx = 4;
  const cy = 22;
  const cw = 812;
  const rowH = 41;
  const ch = rowH * 3; // 123
  const rx = 14;

  const roles = [
    {
      title: 'DevOps Engineer',
      org: 'Government of Nova Scotia',
      period: 'Present',
      current: true,
    },
    {
      title: 'Software Engineer (DevOps)',
      org: 'Wipro',
      period: 'Jul 2024 – May 2025',
      current: false,
    },
    {
      title: 'Cloud Engineer Co-op',
      org: 'DalTRAC',
      period: 'Jan 2024 – Apr 2024',
      current: false,
    },
  ];

  const rowsSvg = roles
    .map((role, idx) => {
      const ry = cy + idx * rowH;
      const midY = ry + rowH / 2;
      const divider =
        idx < roles.length - 1
          ? `<line x1="${cx + 18}" y1="${ry + rowH}" x2="${cx + cw - 18}" y2="${ry + rowH}" stroke="${t.divider}" stroke-opacity="${t.dividerOp}" stroke-width="1" />`
          : '';

      const rightSvg = role.current
        ? `
      <circle cx="${cx + cw - 76}" cy="${midY}" r="2.8" fill="${t.emerald}" />
      <text x="${cx + cw - 18}" y="${midY + 4}" text-anchor="end" fill="${t.emeraldText}" font-family="${FONT_MONO}" font-size="11.5" font-weight="500">Present</text>`
        : `
      <text x="${cx + cw - 18}" y="${midY + 4}" text-anchor="end" fill="${t.textMuted}" font-family="${FONT_MONO}" font-size="11.5" font-weight="400">${esc(role.period)}</text>`;

      return `
    <g>
      <text x="${cx + 18}" y="${midY + 4.2}" font-family="${FONT_SANS}" font-size="13.5" letter-spacing="-0.01em">
        <tspan fill="${t.textPrimary}" font-weight="600">${esc(role.title)}</tspan>
        <tspan fill="${t.textMuted}" font-weight="400">  ·  </tspan>
        <tspan fill="${t.textSecondary}" font-weight="400">${esc(role.org)}</tspan>
      </text>
      ${rightSvg}
      ${divider}
    </g>`;
    })
    .join('');

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Experience: DevOps Engineer at Government of Nova Scotia (Present), Software Engineer (DevOps) at Wipro (Jul 2024 – May 2025), Cloud Engineer Co-op at DalTRAC (Jan 2024 – Apr 2024)">
  <defs>
    ${glassShadowFilter(`exp-sh-${mode}`, mode, { dy: 2, blur: 3 })}
  </defs>

  <text x="4" y="13" fill="${t.textEyebrow}" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" letter-spacing="0.11em">EXPERIENCE</text>

  ${glassRect({ mode, x: cx, y: cy, w: cw, h: ch, rx, filterId: `exp-sh-${mode}` })}
  ${rowsSvg}
</svg>
`;
}

// ---------------------------------------------------------------------------
// 3. Technical Skills — Transparent Canvas + Official Logo Liquid Glass Pills (820 x 176)
// ---------------------------------------------------------------------------

function generateSkills(mode) {
  const t = THEMES[mode];
  const W = 820;
  const H = 176;

  const categories = [
    {
      label: 'Cloud',
      items: [
        { name: 'Azure', icon: 'azure' },
        { name: 'AWS', icon: 'aws' },
      ],
    },
    {
      label: 'DevOps',
      items: [
        { name: 'Docker', icon: 'docker' },
        { name: 'Kubernetes', icon: 'kubernetes' },
        { name: 'Terraform', icon: 'terraform' },
        { name: 'Ansible', icon: 'ansible' },
        { name: 'Jenkins', icon: 'jenkins' },
        { name: 'GitLab', icon: 'gitlab' },
        { name: 'GitHub Actions', icon: 'githubactions' },
      ],
    },
    {
      label: 'Languages',
      items: [
        { name: 'Python', icon: 'python' },
        { name: 'Java', icon: 'java' },
        { name: 'JavaScript', icon: 'javascript' },
        { name: 'Go', icon: 'go' },
        { name: 'Bash', icon: 'bash' },
      ],
    },
    {
      label: 'Tooling',
      items: [
        { name: 'Prometheus', icon: 'prometheus' },
        { name: 'Grafana', icon: 'grafana' },
        { name: 'Git', icon: 'git' },
        { name: 'GitHub', icon: 'github' },
        { name: 'YAML', icon: 'yaml' },
        { name: 'VS Code', icon: 'vscode' },
      ],
    },
  ];

  const startY = 24;
  const rowPitch = 37;
  const pillsStartX = 84;
  const maxRightX = W - 4; // 816
  const pillH = 29;
  const pillRx = 10;
  const pillGap = 6;
  const iconSize = 15;

  const rowsSvg = categories
    .map((cat, rIdx) => {
      const py = startY + rIdx * rowPitch;
      const midY = py + pillH / 2;

      let curX = pillsStartX;
      const pills = cat.items
        .map((item) => {
          const tw = estimateTextWidth(item.name, 12, { weight: 500 });
          // Left pad (10) + icon (15) + gap (7) + text + right pad (11)
          const pw = Math.max(58, 10 + iconSize + 7 + tw + 11);
          const x = curX;
          curX += pw + pillGap;
          if (x + pw > maxRightX) {
            throw new Error(
              `Skills row "${cat.label}" overflowed horizontally: ${x + pw} > ${maxRightX} on "${item.name}"`
            );
          }

          const iconX = x + 10;
          const iconY = +(py + (pillH - iconSize) / 2).toFixed(2);
          const textX = iconX + iconSize + 7;

          return `
      <g>
        ${glassRect({ mode, x, y: py, w: pw, h: pillH, rx: pillRx, filterId: `sk-sh-${mode}`, pill: true })}
        ${renderBrandIcon(item.icon, mode, iconX, iconY, iconSize)}
        <text x="${textX}" y="${midY + 4.1}" fill="${t.textPrimary}" font-family="${FONT_SANS}" font-size="12" font-weight="500" letter-spacing="-0.008em">${esc(item.name)}</text>
      </g>`;
        })
        .join('');

      return `
    <!-- ${cat.label} -->
    <g>
      <text x="4" y="${midY + 4}" fill="${t.textMuted}" font-family="${FONT_SANS}" font-size="12" font-weight="500">${esc(cat.label)}</text>
      ${pills}
    </g>`;
    })
    .join('');

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Skills: Cloud (Azure, AWS), DevOps (Docker, Kubernetes, Terraform, Ansible, Jenkins, GitLab, GitHub Actions), Languages (Python, Java, JavaScript, Go, Bash), Tooling (Prometheus, Grafana, Git, GitHub, YAML, VS Code)">
  <defs>
    ${glassShadowFilter(`sk-sh-${mode}`, mode, { dy: 1.5, blur: 2 })}
  </defs>

  <text x="4" y="13" fill="${t.textEyebrow}" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" letter-spacing="0.11em">SKILLS</text>

  ${rowsSvg}
</svg>
`;
}

// ---------------------------------------------------------------------------
// 4. Minimal Certifications Eyebrow (820 x 20)
// ---------------------------------------------------------------------------

function generateCertsHeader(mode) {
  const t = THEMES[mode];
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="820" height="20" viewBox="0 0 820 20" role="img" aria-label="Certifications">
  <text x="4" y="14" fill="${t.textEyebrow}" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" letter-spacing="0.11em">CERTIFICATIONS</text>
</svg>
`;
}

// ---------------------------------------------------------------------------
// 5. Compact Clickable Certification Liquid Glass Cards (202 x 82)
//    4 × 202 + 3 × 4px inline spaces = 820px (exact alignment to 4..816 rails!)
// ---------------------------------------------------------------------------

function generateCertCard(mode, cert) {
  const t = THEMES[mode];
  const W = 202;
  const H = 82;
  const cx = 4;
  const cy = 4;
  const cw = 194;
  const ch = 72;
  const rx = 13;

  const isAws = cert.icon === 'aws';
  const iconSize = isAws ? 22 : 17;
  const iconX = cx + 14;
  const iconY = isAws ? cy + 10 : cy + 12;

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cert.code)} — ${esc(cert.fullTitle)} (Verify)">
  <defs>
    ${glassShadowFilter(`cert-${cert.slug}-${mode}`, mode, { dy: 2, blur: 3 })}
  </defs>

  ${glassRect({ mode, x: cx, y: cy, w: cw, h: ch, rx, filterId: `cert-${cert.slug}-${mode}` })}

  <!-- Official Vendor Logo + Minimal External Arrow -->
  ${renderBrandIcon(cert.icon, mode, iconX, iconY, iconSize)}
  <text x="${cx + cw - 13}" y="${cy + 23}" text-anchor="end" fill="${t.arrowColor}" font-family="${FONT_SANS}" font-size="12" font-weight="500">↗</text>

  <!-- Credential Code & Title -->
  <text x="${cx + 14}" y="${cy + 46}" fill="${t.textPrimary}" font-family="${FONT_SANS}" font-size="13" font-weight="600" letter-spacing="-0.015em">${esc(cert.code)}</text>
  <text x="${cx + 14}" y="${cy + 61}" fill="${t.textSecondary}" font-family="${FONT_SANS}" font-size="11.2" font-weight="400" letter-spacing="-0.005em">${esc(cert.shortTitle)}</text>
</svg>
`;
}

// ---------------------------------------------------------------------------
// 6. Compact Clickable Connect Liquid Glass Pills (124 x 42)
// ---------------------------------------------------------------------------

function generateConnectPill(mode, item) {
  const t = THEMES[mode];
  const W = 124;
  const H = 42;
  const cx = 4;
  const cy = 4;
  const cw = 116;
  const ch = 32;
  const rx = 16;

  const iconSize = 14;
  const tw = estimateTextWidth(item.label, 12.2, { weight: 500 });
  const contentW = iconSize + 7 + tw;
  const startX = Math.round(cx + (cw - contentW) / 2);
  const iconY = +(cy + (ch - iconSize) / 2).toFixed(2);
  const textX = startX + iconSize + 7;
  const midY = cy + ch / 2;

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(item.label)}">
  <defs>
    ${glassShadowFilter(`conn-${item.slug}-${mode}`, mode, { dy: 1.5, blur: 2.5 })}
  </defs>

  ${glassRect({ mode, x: cx, y: cy, w: cw, h: ch, rx, filterId: `conn-${item.slug}-${mode}`, pill: true })}

  ${renderBrandIcon(item.icon, mode, startX, iconY, iconSize)}
  <text x="${textX}" y="${midY + 4.1}" fill="${t.textPrimary}" font-family="${FONT_SANS}" font-size="12.2" font-weight="500" letter-spacing="-0.01em">${esc(item.label)}</text>
</svg>
`;
}

// ---------------------------------------------------------------------------
// Clean Old Unused SVGs & Generate New Suite
// ---------------------------------------------------------------------------

if (fs.existsSync(ASSETS_DIR)) {
  for (const file of fs.readdirSync(ASSETS_DIR)) {
    if (file.endsWith('.svg')) {
      fs.unlinkSync(path.join(ASSETS_DIR, file));
    }
  }
}

const CERTS = [
  {
    slug: 'az104',
    icon: 'azure',
    code: 'AZ-104',
    shortTitle: 'Azure Administrator',
    fullTitle: 'Microsoft Certified: Azure Administrator Associate',
  },
  {
    slug: 'az900',
    icon: 'azure',
    code: 'AZ-900',
    shortTitle: 'Azure Fundamentals',
    fullTitle: 'Microsoft Certified: Azure Fundamentals',
  },
  {
    slug: 'aws-saa',
    icon: 'aws',
    code: 'AWS SAA',
    shortTitle: 'Solutions Architect',
    fullTitle: 'AWS Certified Solutions Architect – Associate',
  },
  {
    slug: 'aws-ccp',
    icon: 'aws',
    code: 'AWS CCP',
    shortTitle: 'Cloud Practitioner',
    fullTitle: 'AWS Certified Cloud Practitioner',
  },
];

const CONNECTS = [
  { slug: 'linkedin', icon: 'linkedin', label: 'LinkedIn' },
  { slug: 'email', icon: 'gmail', label: 'Email' },
  { slug: 'leetcode', icon: 'leetcode', label: 'LeetCode' },
];

const generated = [];

for (const mode of ['dark', 'light']) {
  generated.push(writeSvg(`header-${mode}.svg`, generateHeader(mode)));
  generated.push(writeSvg(`experience-${mode}.svg`, generateExperience(mode)));
  generated.push(writeSvg(`skills-${mode}.svg`, generateSkills(mode)));
  generated.push(writeSvg(`section-certs-${mode}.svg`, generateCertsHeader(mode)));

  for (const cert of CERTS) {
    generated.push(writeSvg(`cert-${cert.slug}-${mode}.svg`, generateCertCard(mode, cert)));
  }
  for (const item of CONNECTS) {
    generated.push(writeSvg(`connect-${item.slug}-${mode}.svg`, generateConnectPill(mode, item)));
  }
}

console.log(`Generated ${generated.length} minimal gradient-free Liquid Glass SVGs in ${ASSETS_DIR}`);
