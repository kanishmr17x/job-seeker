import { Router } from 'express';
import {
  addEducation,
  addSkill,
  deleteEducation,
  deleteSkill,
  getMyProfile,
  saveMyProfile,
  updateEducation,
  updateSkill,
} from '../controllers/candidateProfileController';
import { authenticate } from '../middleware/authenticate';
import { requireRoles } from '../middleware/authorize';
import { requireDatabase } from '../middleware/requireDatabase';
import { validateRequest } from '../middleware/validateRequest';
import { asyncHandler } from '../utils/asyncHandler';
import {
  educationIdParamsSchema,
  skillIdParamsSchema,
  upsertCandidateProfileSchema,
  upsertEducationSchema,
  upsertSkillSchema,
} from '../validators/candidateProfileValidators';

const candidateProfileRouter = Router();

candidateProfileRouter.use(requireDatabase);
candidateProfileRouter.use(authenticate);
candidateProfileRouter.use(requireRoles('job_seeker'));

candidateProfileRouter.get('/me', asyncHandler(getMyProfile));

candidateProfileRouter.put(
  '/me',
  validateRequest({ body: upsertCandidateProfileSchema }),
  asyncHandler(saveMyProfile),
);

candidateProfileRouter.post(
  '/me',
  validateRequest({ body: upsertCandidateProfileSchema }),
  asyncHandler(saveMyProfile),
);

candidateProfileRouter.post(
  '/me/education',
  validateRequest({ body: upsertEducationSchema }),
  asyncHandler(addEducation),
);

candidateProfileRouter.patch(
  '/me/education/:educationId',
  validateRequest({ params: educationIdParamsSchema, body: upsertEducationSchema }),
  asyncHandler(updateEducation),
);

candidateProfileRouter.delete(
  '/me/education/:educationId',
  validateRequest({ params: educationIdParamsSchema }),
  asyncHandler(deleteEducation),
);

candidateProfileRouter.post(
  '/me/skills',
  validateRequest({ body: upsertSkillSchema }),
  asyncHandler(addSkill),
);

candidateProfileRouter.patch(
  '/me/skills/:skillId',
  validateRequest({ params: skillIdParamsSchema, body: upsertSkillSchema }),
  asyncHandler(updateSkill),
);

candidateProfileRouter.delete(
  '/me/skills/:skillId',
  validateRequest({ params: skillIdParamsSchema }),
  asyncHandler(deleteSkill),
);

export { candidateProfileRouter };
