export declare global {
  type WorkspaceGroup = {
    groupName?: string;
    images: Record<string, SimpleImage>;
    favorites?: string[];
  };

  type WorkspaceState = {
    modelId: string;
    data: {
      generated: {
        default: WorkspaceGroup;
        [key: string]: WorkspaceGroup;
      };
      blended?: WorkspaceGroup;
      mixed?: WorkspaceGroup;
    };
  };

  type SimpleImage = {
    data: string;
    mimeType: string;
    width: number;
    height: number;
    // Older saved workspaces contain the displayable image without latent data.
    latent?: string;
    // Imported metadata is preserved as-is; narrow before sending it.
    style?: unknown;
    styles?: unknown;
  };
}
