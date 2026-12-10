import {
  handleContentImagesDelete,
  handleContentImagesGet,
  handleContentImagesPatch,
  handleContentImagesPost,
} from "@/lib/content-images";

export async function GET(
  _request: Request,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params;
  return handleContentImagesGet("articles", articleId);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params;
  return handleContentImagesPost(request, "articles", articleId);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params;
  return handleContentImagesPatch(request, "articles", articleId);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params;
  return handleContentImagesDelete(request, "articles", articleId);
}
