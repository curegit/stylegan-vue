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
    /** Truncation used for this generation. The latent array itself does not record it. */
    psi?: number;
    latent?: string;
    style?: unknown;
    styles?: unknown;
  };
}
