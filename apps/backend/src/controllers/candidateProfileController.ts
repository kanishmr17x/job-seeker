import type { Request, Response } from 'express';
import {
  addCandidateEducation,
  addCandidateSkill,
  deleteCandidateEducation,
  deleteCandidateSkill,
  getCandidateProfile,
  updateCandidateEducation,
  updateCandidateSkill,
  upsertCandidateProfile,
} from '../services/candidateProfileService';

export async function getMyProfile(req: Request, res: Response): Promise<void> {
  const data = await getCandidateProfile(req.user!.id);

  res.status(200).json({
    success: true,
    message: data.hasProfile
      ? 'Candidate profile retrieved successfully.'
      : 'Candidate profile has not been completed yet.',
    data,
  });
}

export async function saveMyProfile(req: Request, res: Response): Promise<void> {
  const result = await upsertCandidateProfile(req.user!.id, req.body);

  res.status(result.created ? 201 : 200).json({
    success: true,
    message: result.created
      ? 'Candidate profile created successfully.'
      : 'Candidate profile updated successfully.',
    data: result.data,
  });
}

export async function addEducation(req: Request, res: Response): Promise<void> {
  const data = await addCandidateEducation(req.user!.id, req.body);

  res.status(201).json({
    success: true,
    message: 'Education record added successfully.',
    data,
  });
}

export async function updateEducation(
  req: Request,
  res: Response,
): Promise<void> {
  const educationId = req.params.educationId as string;
  const data = await updateCandidateEducation(
    req.user!.id,
    educationId,
    req.body,
  );

  res.status(200).json({
    success: true,
    message: 'Education record updated successfully.',
    data,
  });
}

export async function deleteEducation(
  req: Request,
  res: Response,
): Promise<void> {
  const educationId = req.params.educationId as string;
  const data = await deleteCandidateEducation(req.user!.id, educationId);

  res.status(200).json({
    success: true,
    message: 'Education record deleted successfully.',
    data,
  });
}

export async function addSkill(req: Request, res: Response): Promise<void> {
  const data = await addCandidateSkill(req.user!.id, req.body);

  res.status(201).json({
    success: true,
    message: 'Skill added successfully.',
    data,
  });
}

export async function updateSkill(req: Request, res: Response): Promise<void> {
  const skillId = req.params.skillId as string;
  const data = await updateCandidateSkill(req.user!.id, skillId, req.body);

  res.status(200).json({
    success: true,
    message: 'Skill updated successfully.',
    data,
  });
}

export async function deleteSkill(req: Request, res: Response): Promise<void> {
  const skillId = req.params.skillId as string;
  const data = await deleteCandidateSkill(req.user!.id, skillId);

  res.status(200).json({
    success: true,
    message: 'Skill removed successfully.',
    data,
  });
}
