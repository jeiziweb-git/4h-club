import {
  handleContentImagesDelete,
  handleContentImagesGet,
  handleContentImagesPatch,
  handleContentImagesPost,
} from "@/lib/content-images";

export async function GET(
  _request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  return handleContentImagesGet("events", eventId);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  return handleContentImagesPost(request, "events", eventId);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  return handleContentImagesPatch(request, "events", eventId);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  return handleContentImagesDelete(request, "events", eventId);
}
