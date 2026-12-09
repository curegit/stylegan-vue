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
    model: string;
    data: string;
    mimeType: string;
    width: number;
    height: number;
    label?: string | null;
    latent?: string;
    style?: unknown;
    styles?: unknown;
  };
}
