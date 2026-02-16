import { google } from "googleapis";
import { storage } from "../storage";

const SCOPES = [
  "https://www.googleapis.com/auth/presentations",
  "https://www.googleapis.com/auth/drive.readonly",
];

export function getOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

export function getAuthUrl() {
  const oauth2Client = getOAuth2Client();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
  });
}

export async function handleCallback(code: string) {
  const oauth2Client = getOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  await storage.upsertGoogleToken({
    accessToken: tokens.access_token ?? null,
    refreshToken: tokens.refresh_token ?? null,
    expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
  });
  return tokens;
}

export async function getAuthenticatedClient() {
  const token = await storage.getGoogleToken();
  if (!token || !token.refreshToken) {
    throw new Error("Google not connected. Please authenticate first.");
  }
  const oauth2Client = getOAuth2Client();
  oauth2Client.setCredentials({
    access_token: token.accessToken,
    refresh_token: token.refreshToken,
    expiry_date: token.expiryDate ? token.expiryDate.getTime() : undefined,
  });

  oauth2Client.on("tokens", async (newTokens) => {
    await storage.upsertGoogleToken({
      accessToken: newTokens.access_token ?? token.accessToken,
      refreshToken: newTokens.refresh_token ?? token.refreshToken,
      expiryDate: newTokens.expiry_date ? new Date(newTokens.expiry_date) : token.expiryDate,
    });
  });

  return oauth2Client;
}

export function extractPresentationId(url: string): string {
  const match = url.match(/\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) throw new Error("Invalid Google Slides URL");
  return match[1];
}

export async function fetchPresentation(presentationId: string) {
  const auth = await getAuthenticatedClient();
  const slidesApi = google.slides({ version: "v1", auth });
  const res = await slidesApi.presentations.get({ presentationId });
  return res.data;
}

export async function getDeckThumbnail(presentationId: string): Promise<string | null> {
  try {
    const auth = await getAuthenticatedClient();
    const drive = google.drive({ version: "v3", auth });
    const res = await drive.files.get({
      fileId: presentationId,
      fields: "thumbnailLink",
    });
    return res.data.thumbnailLink ?? null;
  } catch {
    return null;
  }
}

interface IndexedSlide {
  googleSlideObjectId: string;
  orderIndex: number;
  currentTitle: string | null;
  extractedText: string;
}

export function indexSlides(presentation: any): IndexedSlide[] {
  const pages = presentation.slides || [];
  return pages.map((page: any, idx: number) => {
    let title: string | null = null;
    const textParts: string[] = [];

    for (const element of page.pageElements || []) {
      if (element.shape?.text?.textElements) {
        const shapeText = element.shape.text.textElements
          .filter((te: any) => te.textRun?.content)
          .map((te: any) => te.textRun.content.trim())
          .filter((t: string) => t.length > 0)
          .join(" ");

        if (shapeText) {
          textParts.push(shapeText);
          if (!title && element.shape.placeholder?.type === "TITLE") {
            title = shapeText;
          } else if (!title && element.shape.placeholder?.type === "CENTERED_TITLE") {
            title = shapeText;
          }
        }
      }
    }

    if (!title && textParts.length > 0) {
      title = textParts[0].substring(0, 100);
    }

    return {
      googleSlideObjectId: page.objectId,
      orderIndex: idx,
      currentTitle: title,
      extractedText: textParts.join("\n"),
    };
  });
}

interface SpecAfter {
  proposedTitle: string;
  proposedBullets: string[];
  speakerNotes?: string;
  composition?: string;
  density?: string;
}

export async function applyTextToSlide(
  presentationId: string,
  googleSlideObjectId: string,
  specAfter: SpecAfter
) {
  const auth = await getAuthenticatedClient();
  const slidesApi = google.slides({ version: "v1", auth });

  const presentation = await slidesApi.presentations.get({ presentationId });
  const page = presentation.data.slides?.find(
    (s: any) => s.objectId === googleSlideObjectId
  );

  if (!page) throw new Error(`Slide ${googleSlideObjectId} not found`);

  const requests: any[] = [];
  let titleShapeId: string | null = null;
  let bodyShapeId: string | null = null;

  for (const element of page.pageElements || []) {
    const placeholderType = element.shape?.placeholder?.type;
    if (placeholderType === "TITLE" || placeholderType === "CENTERED_TITLE") {
      titleShapeId = element.objectId!;
    } else if (placeholderType === "BODY" || placeholderType === "SUBTITLE") {
      bodyShapeId = element.objectId!;
    }
  }

  if (titleShapeId && specAfter.proposedTitle) {
    requests.push({
      deleteText: {
        objectId: titleShapeId,
        textRange: { type: "ALL" },
      },
    });
    requests.push({
      insertText: {
        objectId: titleShapeId,
        text: specAfter.proposedTitle,
        insertionIndex: 0,
      },
    });
  }

  if (bodyShapeId && specAfter.proposedBullets?.length > 0) {
    const bodyText = specAfter.proposedBullets.join("\n");
    requests.push({
      deleteText: {
        objectId: bodyShapeId,
        textRange: { type: "ALL" },
      },
    });
    requests.push({
      insertText: {
        objectId: bodyShapeId,
        text: bodyText,
        insertionIndex: 0,
      },
    });
  }

  if (!titleShapeId && specAfter.proposedTitle) {
    const titleId = `title_${Date.now()}`;
    requests.push({
      createShape: {
        objectId: titleId,
        shapeType: "TEXT_BOX",
        elementProperties: {
          pageObjectId: googleSlideObjectId,
          size: {
            width: { magnitude: 600, unit: "PT" },
            height: { magnitude: 50, unit: "PT" },
          },
          transform: {
            scaleX: 1, scaleY: 1,
            translateX: 40, translateY: 30,
            unit: "PT",
          },
        },
      },
    });
    requests.push({
      insertText: {
        objectId: titleId,
        text: specAfter.proposedTitle,
        insertionIndex: 0,
      },
    });
    requests.push({
      updateTextStyle: {
        objectId: titleId,
        style: { fontSize: { magnitude: 24, unit: "PT" }, bold: true },
        textRange: { type: "ALL" },
        fields: "fontSize,bold",
      },
    });
  }

  if (!bodyShapeId && specAfter.proposedBullets?.length > 0) {
    const bodyId = `body_${Date.now()}`;
    const bodyText = specAfter.proposedBullets.join("\n");
    requests.push({
      createShape: {
        objectId: bodyId,
        shapeType: "TEXT_BOX",
        elementProperties: {
          pageObjectId: googleSlideObjectId,
          size: {
            width: { magnitude: 600, unit: "PT" },
            height: { magnitude: 300, unit: "PT" },
          },
          transform: {
            scaleX: 1, scaleY: 1,
            translateX: 40, translateY: 100,
            unit: "PT",
          },
        },
      },
    });
    requests.push({
      insertText: {
        objectId: bodyId,
        text: bodyText,
        insertionIndex: 0,
      },
    });
    requests.push({
      updateTextStyle: {
        objectId: bodyId,
        style: { fontSize: { magnitude: 16, unit: "PT" } },
        textRange: { type: "ALL" },
        fields: "fontSize",
      },
    });
  }

  if (requests.length > 0) {
    await slidesApi.presentations.batchUpdate({
      presentationId,
      requestBody: { requests },
    });
  }

  return { updated: requests.length > 0 };
}
