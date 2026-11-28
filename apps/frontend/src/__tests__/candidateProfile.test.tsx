import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AxiosAdapter } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { CandidateProfilePage } from '../pages/CandidateProfilePage';
import { ProtectedRoute } from '../routes/ProtectedRoute';
import { RoleRoute } from '../routes/RoleRoute';
import { apiClient, registerUnauthorizedHandler } from '../services/apiClient';
import { clearAccessToken, setAccessToken } from '../services/tokenStore';
import type { AuthUser } from '../types/auth';
import type { CandidateProfileData } from '../types/profile';

const candidateUser: AuthUser = {
  id: '6745a1b2c3d4e5f600000201',
  fullName: 'Kanish Student',
  email: 'kanish.student@example.com',
  role: 'job_seeker',
  accountStatus: 'active',
  recruiterStatus: null,
  createdAt: '2026-11-26T00:00:00.000Z',
  updatedAt: '2026-11-26T00:00:00.000Z',
};

const baseProfileData: CandidateProfileData = {
  user: candidateUser,
  hasProfile: true,
  profile: {
    id: '6745a1b2c3d4e5f600000299',
    userId: candidateUser.id,
    headline: 'CS Undergraduate & Backend Developer',
    bio: 'Building full-stack TypeScript and FastAPI projects with real authentication and MongoDB.',
    phoneNumber: '+91 9876543210',
    location: { city: 'Bengaluru', state: 'Karnataka', country: 'India' },
    socialLinks: {
      github: 'https://github.com/kanish',
      linkedin: 'https://linkedin.com/in/kanish',
    },
    preferredRoles: ['Backend Intern'],
    preferredEmploymentTypes: ['internship'],
    preferredLocations: ['Remote'],
    education: [],
    skills: [],
    skillItems: [],
    createdAt: '2026-11-27T00:00:00.000Z',
    updatedAt: '2026-11-27T00:00:00.000Z',
  },
  completion: {
    percentage: 70,
    completedSections: [
      'Full name',
      'Professional headline',
      'Career objective',
      'Phone & location',
      'Online profiles',
      'Career preferences',
    ],
    missingSections: ['Education', 'Skills'],
  },
};

function renderProfileRoute() {
  setAccessToken('candidate_jwt');
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard/profile']}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route element={<RoleRoute allowedRoles={['job_seeker']} />}>
                  <Route path="/dashboard/profile" element={<CandidateProfilePage />} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('Phases 1–3 Frontend — CandidateProfilePage (Profile, Education & Skills)', () => {
  const originalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    clearAccessToken();
    registerUnauthorizedHandler(null);
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    clearAccessToken();
  });

  it('shows loading state, renders empty state, validates URLs, and saves profile', async () => {
    let savedOnce = false;
    let resolveProfileLoad!: () => void;
    const profileGate = new Promise<void>((resolve) => {
      resolveProfileLoad = resolve;
    });

    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/me') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'OK',
            data: {
              user: savedOnce
                ? { ...candidateUser, fullName: 'Kanish Updated' }
                : candidateUser,
            },
          },
        };
      }
      if (config.url === '/users/profile/me' && config.method === 'get') {
        await profileGate;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Missing',
            data: {
              user: candidateUser,
              hasProfile: false,
              profile: null,
              completion: {
                percentage: 10,
                completedSections: ['Full name'],
                missingSections: [
                  'Professional headline',
                  'Career objective',
                  'Phone & location',
                  'Online profiles',
                  'Career preferences',
                  'Education',
                  'Skills',
                ],
              },
            },
          },
        };
      }
      if (config.url === '/users/profile/me' && config.method === 'put') {
        savedOnce = true;
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Created',
            data: {
              ...baseProfileData,
              user: { ...candidateUser, fullName: 'Kanish Updated' },
            },
          },
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    }) as AxiosAdapter;

    renderProfileRoute();

    expect(
      await screen.findByLabelText('Loading student profile'),
    ).toBeInTheDocument();

    resolveProfileLoad();

    expect(
      await screen.findByText('Complete your student profile'),
    ).toBeInTheDocument();
    expect(screen.getByText('10% Complete')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Set Up Profile/i }));

    fireEvent.change(screen.getByLabelText(/LinkedIn URL/i), {
      target: { value: 'javascript:alert(1)' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));

    expect(
      await screen.findByText(/LinkedIn URL must start with http:\/\/ or https:\/\/\./i),
    ).toBeInTheDocument();
    expect(savedOnce).toBe(false);

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Kanish Updated' },
    });
    fireEvent.change(screen.getByLabelText(/Professional headline/i), {
      target: { value: 'CS Undergraduate & Backend Developer' },
    });
    fireEvent.change(screen.getByLabelText(/LinkedIn URL/i), {
      target: { value: 'https://linkedin.com/in/kanish' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));

    await waitFor(() => {
      expect(screen.getByText('70% Complete')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Kanish Updated').length).toBeGreaterThanOrEqual(1);
  });

  it('supports education CRUD and categorized skills CRUD reaching 100% completion', async () => {
    const withEdu: CandidateProfileData = {
      ...baseProfileData,
      profile: {
        ...baseProfileData.profile!,
        education: [
          {
            id: 'edu_1',
            institution: 'NIT Karnataka',
            degree: 'B.Tech',
            fieldOfStudy: 'Computer Science',
            startYear: 2022,
            endYear: 2026,
            isCurrent: true,
            grade: '8.9 CGPA',
          },
        ],
      },
      completion: {
        percentage: 85,
        completedSections: [
          ...baseProfileData.completion.completedSections,
          'Education',
        ],
        missingSections: ['Skills'],
      },
    };

    const withEduAndSkills: CandidateProfileData = {
      ...withEdu,
      profile: {
        ...withEdu.profile!,
        skills: ['typescript', 'docker'],
        skillItems: [
          { id: 'skill_1', name: 'TypeScript', category: 'technical' },
          { id: 'skill_2', name: 'Docker', category: 'tools' },
        ],
      },
      completion: {
        percentage: 100,
        completedSections: [
          ...withEdu.completion.completedSections,
          'Skills',
        ],
        missingSections: [],
      },
    };

    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/me') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'OK', data: { user: candidateUser } },
        };
      }
      if (config.url === '/users/profile/me' && config.method === 'get') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'OK', data: baseProfileData },
        };
      }
      if (config.url === '/users/profile/me/education' && config.method === 'post') {
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: { success: true, message: 'Added', data: withEdu },
        };
      }
      if (config.url === '/users/profile/me/skills' && config.method === 'post') {
        const body =
          typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        if (body.name === 'TypeScript') {
          return {
            status: 201,
            statusText: 'Created',
            headers: {},
            config,
            data: {
              success: true,
              message: 'Added',
              data: {
                ...withEdu,
                profile: {
                  ...withEdu.profile!,
                  skills: ['typescript'],
                  skillItems: [
                    { id: 'skill_1', name: 'TypeScript', category: 'technical' },
                  ],
                },
                completion: withEduAndSkills.completion,
              },
            },
          };
        }
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: { success: true, message: 'Added', data: withEduAndSkills },
        };
      }
      if (
        config.url === '/users/profile/me/skills/skill_1' &&
        config.method === 'patch'
      ) {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Updated',
            data: {
              ...withEduAndSkills,
              profile: {
                ...withEduAndSkills.profile!,
                skills: ['python', 'docker'],
                skillItems: [
                  { id: 'skill_1', name: 'Python', category: 'languages' },
                  { id: 'skill_2', name: 'Docker', category: 'tools' },
                ],
              },
            },
          },
        };
      }
      if (
        config.url === '/users/profile/me/skills/skill_1' &&
        config.method === 'delete'
      ) {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Deleted',
            data: {
              ...withEduAndSkills,
              profile: {
                ...withEduAndSkills.profile!,
                skills: ['docker'],
                skillItems: [
                  { id: 'skill_2', name: 'Docker', category: 'tools' },
                ],
              },
            },
          },
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    }) as AxiosAdapter;

    renderProfileRoute();

    expect(await screen.findByText('No education added yet')).toBeInTheDocument();
    expect(screen.getByText('No skills added yet')).toBeInTheDocument();

    // Add Education -> 85%
    fireEvent.click(screen.getAllByRole('button', { name: /Add Education/i })[0]);
    fireEvent.change(screen.getByLabelText(/Institution/i), {
      target: { value: 'NIT Karnataka' },
    });
    fireEvent.change(screen.getByLabelText(/Degree/i), {
      target: { value: 'B.Tech' },
    });
    fireEvent.change(screen.getByLabelText(/Field of study/i), {
      target: { value: 'Computer Science' },
    });
    fireEvent.change(screen.getByLabelText(/Start year/i), {
      target: { value: '2022' },
    });
    fireEvent.change(screen.getByLabelText(/End year/i), {
      target: { value: '2026' },
    });
    const submitAddEduBtns = screen.getAllByRole('button', { name: /Add Education/i });
    fireEvent.click(submitAddEduBtns[submitAddEduBtns.length - 1]);

    expect(await screen.findByText('NIT Karnataka')).toBeInTheDocument();
    expect(screen.getByText('85% Complete')).toBeInTheDocument();

    // Add Skills -> 100%
    fireEvent.change(screen.getByLabelText(/Skill name/i), {
      target: { value: 'TypeScript' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Skill/i }));

    expect(await screen.findByText('TypeScript')).toBeInTheDocument();
    expect(screen.getByText('100% Complete')).toBeInTheDocument();

    // Duplicate client guard blocks second TypeScript before network
    fireEvent.change(screen.getByLabelText(/Skill name/i), {
      target: { value: 'typescript' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Skill/i }));
    expect(
      await screen.findByText('This skill is already listed on your profile.'),
    ).toBeInTheDocument();

    // Add Docker under Tools
    fireEvent.change(screen.getByLabelText(/Skill name/i), {
      target: { value: 'Docker' },
    });
    fireEvent.change(screen.getByLabelText(/Category/i), {
      target: { value: 'tools' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Skill/i }));
    expect(await screen.findByText('Docker')).toBeInTheDocument();

    // Filter by category
    fireEvent.click(screen.getByRole('button', { name: /Tools & Platforms \(1\)/i }));
    expect(screen.queryByText('TypeScript')).not.toBeInTheDocument();
    expect(screen.getByText('Docker')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /All \(2\)/i }));

    // Edit TypeScript -> Python
    fireEvent.click(screen.getByRole('button', { name: 'Edit TypeScript' }));
    const editInput = screen.getAllByLabelText(/Skill name/i)[1];
    fireEvent.change(editInput, { target: { value: 'Python' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Skill/i }));

    expect(await screen.findByText('Python')).toBeInTheDocument();

    // Remove Python
    fireEvent.click(screen.getByRole('button', { name: 'Remove Python' }));
    await waitFor(() => {
      expect(screen.queryByText('Python')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Docker')).toBeInTheDocument();
  });

  it('displays retryable error state when profile load fails', async () => {
    let shouldFail = true;

    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/me') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'OK', data: { user: candidateUser } },
        };
      }
      if (config.url === '/users/profile/me' && config.method === 'get') {
        if (shouldFail) {
          throw {
            isAxiosError: true,
            response: {
              status: 503,
              data: {
                success: false,
                message: 'Database unavailable.',
                code: 'DATABASE_UNAVAILABLE',
              },
            },
            config,
          };
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'OK', data: baseProfileData },
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    }) as AxiosAdapter;

    renderProfileRoute();

    expect(
      await screen.findByText('Unable to load student profile'),
    ).toBeInTheDocument();
    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));

    await waitFor(() => {
      expect(
        screen.getByText('CS Undergraduate & Backend Developer'),
      ).toBeInTheDocument();
    });
  });
});
