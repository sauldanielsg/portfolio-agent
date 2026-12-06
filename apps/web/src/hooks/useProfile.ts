import { useEffect, useState } from 'react';
import type { Profile } from '../types/profile';

export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      try {
        const response = await fetch("/api/v1/profile", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Could not load the resume.");
        }

        const data: Profile = await response.json();
        setProfile(data);
      } catch (error) {
        if (!controller.signal.aborted) {
          setProfileError(
            error instanceof Error ? error.message : "Could not load the resume."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setProfileLoading(false);
        }
      }
    }

    void loadProfile();

    return () => controller.abort();
  }, []);

  return { profile, profileLoading, profileError };
}
