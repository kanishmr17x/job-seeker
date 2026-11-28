import type { ApiSuccessResponse } from '../types/api';
import type {
  CandidateProfileData,
  UpsertCandidateProfilePayload,
  UpsertEducationPayload,
  UpsertSkillPayload,
} from '../types/profile';
import { apiClient } from './apiClient';

export const candidateProfileService = {
  async getMyProfile(): Promise<CandidateProfileData> {
    const response =
      await apiClient.get<ApiSuccessResponse<CandidateProfileData>>(
        '/users/profile/me',
      );
    return response.data.data;
  },

  async saveMyProfile(
    payload: UpsertCandidateProfilePayload,
  ): Promise<CandidateProfileData> {
    const response = await apiClient.put<
      ApiSuccessResponse<CandidateProfileData>
    >('/users/profile/me', payload);
    return response.data.data;
  },

  async addEducation(
    payload: UpsertEducationPayload,
  ): Promise<CandidateProfileData> {
    const response = await apiClient.post<
      ApiSuccessResponse<CandidateProfileData>
    >('/users/profile/me/education', payload);
    return response.data.data;
  },

  async updateEducation(
    educationId: string,
    payload: UpsertEducationPayload,
  ): Promise<CandidateProfileData> {
    const response = await apiClient.patch<
      ApiSuccessResponse<CandidateProfileData>
    >(`/users/profile/me/education/${educationId}`, payload);
    return response.data.data;
  },

  async deleteEducation(educationId: string): Promise<CandidateProfileData> {
    const response = await apiClient.delete<
      ApiSuccessResponse<CandidateProfileData>
    >(`/users/profile/me/education/${educationId}`);
    return response.data.data;
  },

  async addSkill(payload: UpsertSkillPayload): Promise<CandidateProfileData> {
    const response = await apiClient.post<
      ApiSuccessResponse<CandidateProfileData>
    >('/users/profile/me/skills', payload);
    return response.data.data;
  },

  async updateSkill(
    skillId: string,
    payload: UpsertSkillPayload,
  ): Promise<CandidateProfileData> {
    const response = await apiClient.patch<
      ApiSuccessResponse<CandidateProfileData>
    >(`/users/profile/me/skills/${skillId}`, payload);
    return response.data.data;
  },

  async deleteSkill(skillId: string): Promise<CandidateProfileData> {
    const response = await apiClient.delete<
      ApiSuccessResponse<CandidateProfileData>
    >(`/users/profile/me/skills/${skillId}`);
    return response.data.data;
  },
};
