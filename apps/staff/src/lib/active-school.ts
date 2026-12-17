import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ActiveSchoolState {
  schoolId: string | null;
  setSchoolId: (id: string | null) => void;
}

/** The school the user is currently working in. Server data stays in React Query. */
export const useActiveSchool = create<ActiveSchoolState>()(
  persist(
    (set) => ({
      schoolId: null,
      setSchoolId: (schoolId) => set({ schoolId }),
    }),
    { name: 'edutrack.active-school' },
  ),
);
