import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;

  const schema = {
    openapi: "3.1.0",
    info: {
      title: "ALT Marketing Content Intake API",
      version: "1.0.0",
      description:
        "Submit marketing campaign briefs to create review-ready multi-platform drafts. Drafts are always saved as in_review and never auto-published.",
    },
    servers: [{ url: origin }],
    security: [{ bearerAuth: [] }],
    paths: {
      "/api/intake/draft": {
        post: {
          operationId: "createIntakeDraft",
          summary: "Create a campaign draft for team review",
          description:
            "Validates the brief against NDA and internal URL guardrails, generates platform-adapted copy, saves the campaign in in_review status, and returns the review link.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title", "brief"],
                  properties: {
                    title: {
                      type: "string",
                      minLength: 1,
                      maxLength: 200,
                      description: "Short campaign title.",
                    },
                    brief: {
                      type: "string",
                      minLength: 1,
                      maxLength: 5000,
                      description: "Raw campaign brief or announcement details.",
                    },
                    goal: {
                      type: "string",
                      maxLength: 500,
                      description: "Optional campaign goal (e.g., lead gen, awareness).",
                    },
                    targetUrl: {
                      type: "string",
                      format: "uri",
                      description: "Optional destination URL.",
                    },
                    platforms: {
                      type: "array",
                      items: {
                        type: "string",
                        enum: ["linkedin", "x", "facebook", "instagram"],
                      },
                      description: "Target social platforms. Defaults to all 4.",
                    },
                    tone4E: {
                      type: "string",
                      enum: ["educate", "entertain", "empower", "engage"],
                      description: "Optional 4E marketing tone mode.",
                    },
                    outputLanguage: {
                      type: "string",
                      enum: ["auto", "ja", "th", "en"],
                      description: "Output copy language. Defaults to auto.",
                    },
                    requester: {
                      type: "string",
                      maxLength: 120,
                      description: "Optional requester identifier for audit logs.",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "201": {
              description: "Draft created and queued for human review.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      campaignId: { type: "string" },
                      status: { type: "string", enum: ["in_review"] },
                      reviewUrl: { type: "string" },
                      aiSource: { type: "string" },
                    },
                  },
                },
              },
            },
            "400": { description: "Invalid request payload." },
            "401": { description: "Missing or invalid Bearer token." },
            "422": {
              description: "Blocked by NDA or internal URL security guardrail.",
            },
            "503": { description: "INTAKE_API_KEY is not configured on the server." },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Set INTAKE_API_KEY as the Bearer token.",
        },
      },
    },
  };

  return NextResponse.json(schema);
}
