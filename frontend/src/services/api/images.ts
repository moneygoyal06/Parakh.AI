import { apiClient } from "./client";
import type { ImageUploadResponse } from "../../types/api";

export const imagesApi = {
  /**
   * Upload an inspection package image using multipart/form-data.
   * POST /inspection/{id}/images
   */
  async upload(
    inspectionId: string,
    file: File,
    imageType: "FRONT" | "BACK" | "SIDE" | "TOP" | "OTHER" | string = "OTHER"
  ): Promise<ImageUploadResponse> {
    const formData = new FormData();
    formData.append("image", file);
    formData.append("image_type", imageType.toUpperCase());

    return apiClient.post<ImageUploadResponse>(
      `/inspection/${inspectionId}/images`,
      formData
    );
  },

  /**
   * Upload multiple package images across multiple angles using multipart/form-data.
   * POST /inspection/{id}/images/batch
   */
  async uploadBatch(
    inspectionId: string,
    filesWithTypes: { file: File; imageType: string }[]
  ): Promise<ImageUploadResponse[]> {
    const formData = new FormData();
    for (const item of filesWithTypes) {
      formData.append("images", item.file);
      formData.append("image_types", item.imageType.toUpperCase());
    }
    return apiClient.post<ImageUploadResponse[]>(
      `/inspection/${inspectionId}/images/batch`,
      formData
    );
  },
};
