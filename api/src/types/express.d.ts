import "express-serve-static-core";

declare module "express-serve-static-core" {
  interface Request {
    session: {
      userId: string;
      appId: string;
      organizationId: string;
      projectId: string;
      roles: string[];
    };
  }
}
