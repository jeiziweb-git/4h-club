import {
  ID_CARD_EXPORT_SCALE,
  ID_CARD_HEIGHT,
  ID_CARD_WIDTH,
  getFontFamilyCss,
  idTemplateBackgroundUrl,
  resolveElementText,
  type IdCardMemberData,
  type IdTemplateElement,
  type IdTemplateSideConfig,
} from "@/lib/id-template";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  borderRadius = 0
) {
  ctx.save();
  if (borderRadius > 0) {
    drawRoundedRectPath(ctx, x, y, w, h, borderRadius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  borderRadius = 0
) {
  ctx.save();
  if (borderRadius > 0) {
    drawRoundedRectPath(ctx, x, y, w, h, borderRadius);
    ctx.clip();
  }
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;

  if (imgRatio > boxRatio) {
    drawW = w;
    drawH = w / imgRatio;
    drawY = y + (h - drawH) / 2;
  } else {
    drawH = h;
    drawW = h * imgRatio;
    drawX = x + (w - drawW) / 2;
  }

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  el: IdTemplateElement,
  text: string
) {
  const fontSize = el.fontSize ?? 18;
  const fontWeight = el.fontWeight ?? "500";
  const fontFamily = getFontFamilyCss(el.fontFamily);
  const color = el.color ?? "#172E23";
  const align = el.textAlign ?? "left";
  const lineHeight = fontSize * 1.25;

  ctx.save();
  ctx.beginPath();
  ctx.rect(el.x, el.y, el.width, el.height);
  ctx.clip();

  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  ctx.textAlign = align;

  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const testLine = `${currentLine} ${words[i]}`;
      if (ctx.measureText(testLine).width <= el.width) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }

  const anchorX =
    align === "center"
      ? el.x + el.width / 2
      : align === "right"
        ? el.x + el.width
        : el.x;

  for (let i = 0; i < lines.length; i++) {
    const lineY = el.y + i * lineHeight;
    if (lineY + fontSize > el.y + el.height + 4) break;
    ctx.fillText(lines[i], anchorX, lineY);
  }

  ctx.restore();
}

function drawPhotoPlaceholder(
  ctx: CanvasRenderingContext2D,
  el: IdTemplateElement
) {
  const r = el.borderRadius ?? 10;
  ctx.save();
  drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, r);
  ctx.fillStyle = "#F5F4EE";
  ctx.fill();

  // Simple person silhouette
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height * 0.4;
  const headR = Math.min(el.width, el.height) * 0.16;

  ctx.fillStyle = "rgba(130, 141, 108, 0.55)";
  ctx.beginPath();
  ctx.arc(cx, cy, headR, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(
    cx,
    el.y + el.height * 0.74,
    headR * 1.75,
    headR * 1.15,
    0,
    Math.PI,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();
}

export interface RenderIdCardOptions {
  scale?: number;
  isSamplePreview?: boolean;
}

export async function renderIdCardSideToCanvas(
  side: IdTemplateSideConfig,
  member: IdCardMemberData,
  options: RenderIdCardOptions = {}
): Promise<HTMLCanvasElement> {
  const scale = options.scale ?? ID_CARD_EXPORT_SCALE;
  const canvas = document.createElement("canvas");
  canvas.width = ID_CARD_WIDTH * scale;
  canvas.height = ID_CARD_HEIGHT * scale;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize canvas rendering context.");
  }

  ctx.scale(scale, scale);

  // Base background color
  ctx.fillStyle = side.backgroundColor || "#FFFFFF";
  ctx.fillRect(0, 0, ID_CARD_WIDTH, ID_CARD_HEIGHT);

  // Background image if configured
  const bgUrl = idTemplateBackgroundUrl(side.backgroundKey);
  if (bgUrl) {
    const bgImg = await loadImage(bgUrl);
    if (bgImg) {
      drawImageCover(ctx, bgImg, 0, 0, ID_CARD_WIDTH, ID_CARD_HEIGHT, 0);
    }
  }

  // Preload images needed for visible elements
  const needsLogo = side.elements.some((e) => e.visible && e.type === "organization_logo");
  const needsPhoto = side.elements.some(
    (e) => e.visible && e.type === "member_photo" && Boolean(member.profilePhotoUrl)
  );
  const needsQr = side.elements.some(
    (e) => e.visible && e.type === "qr_code" && Boolean(member.qrDataUrl)
  );

  const [logoImg, photoImg, qrImg] = await Promise.all([
    needsLogo ? loadImage("/images/4h-calapan-logo.png") : Promise.resolve(null),
    needsPhoto && member.profilePhotoUrl ? loadImage(member.profilePhotoUrl) : Promise.resolve(null),
    needsQr && member.qrDataUrl ? loadImage(member.qrDataUrl) : Promise.resolve(null),
  ]);

  for (const el of side.elements) {
    if (!el.visible) continue;

    if (el.type === "member_photo") {
      const r = el.borderRadius ?? 10;
      const hasBorder = el.borderEnabled !== false && (el.borderWidth ?? 2) > 0;
      const borderWidth = hasBorder ? (el.borderWidth ?? 2) : 0;
      const borderColor = el.borderColor ?? "#172E23";

      if (photoImg) {
        if (el.photoFit === "contain") {
          drawImageContain(ctx, photoImg, el.x, el.y, el.width, el.height, r);
        } else {
          drawImageCover(ctx, photoImg, el.x, el.y, el.width, el.height, r);
        }
      } else {
        drawPhotoPlaceholder(ctx, el);
      }

      if (hasBorder && borderWidth > 0) {
        ctx.save();
        drawRoundedRectPath(
          ctx,
          el.x + borderWidth / 2,
          el.y + borderWidth / 2,
          Math.max(1, el.width - borderWidth),
          Math.max(1, el.height - borderWidth),
          r
        );
        ctx.lineWidth = borderWidth;
        ctx.strokeStyle = borderColor;
        ctx.stroke();
        ctx.restore();
      }
      continue;
    }

    if (el.type === "organization_logo") {
      if (logoImg) {
        drawImageContain(
          ctx,
          logoImg,
          el.x,
          el.y,
          el.width,
          el.height,
          el.borderRadius ?? 0
        );
      }
      continue;
    }

    if (el.type === "qr_code") {
      ctx.save();
      ctx.fillStyle = "#FFFFFF";
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, el.borderRadius ?? 6);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(23, 46, 35, 0.16)";
      ctx.stroke();
      ctx.restore();

      if (qrImg) {
        drawImageContain(
          ctx,
          qrImg,
          el.x + 4,
          el.y + 4,
          el.width - 8,
          el.height - 8,
          0
        );
      }
      continue;
    }

    const text = resolveElementText(el, member);
    if (text) {
      drawWrappedText(ctx, el, text);
    }
  }

  // Subtle border
  ctx.strokeStyle = "rgba(23, 46, 35, 0.18)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, ID_CARD_WIDTH - 2, ID_CARD_HEIGHT - 2);

  if (options.isSamplePreview) {
    ctx.save();
    ctx.translate(ID_CARD_WIDTH / 2, ID_CARD_HEIGHT / 2);
    ctx.rotate(-Math.PI / 10);
    ctx.font = "700 44px system-ui, sans-serif";
    ctx.fillStyle = "rgba(23, 46, 35, 0.14)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SAMPLE PREVIEW • NOT AN OFFICIAL ID", 0, 0);
    ctx.restore();
  }

  return canvas;
}

export async function downloadIdCardSidePng(
  side: IdTemplateSideConfig,
  member: IdCardMemberData,
  filename: string,
  options: RenderIdCardOptions = {}
): Promise<void> {
  const canvas = await renderIdCardSideToCanvas(side, member, options);
  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
