import { API_BASE } from '@/lib/api';
import {
  CollegeDirectorySection,
  type PublicCollegeItem,
} from '@/components/college-directory-section';

export const dynamic = 'force-dynamic';

async function getCollegesPageData(): Promise<{
  colleges: PublicCollegeItem[];
  collegesBanner: string | null;
}> {
  try {
    if (!API_BASE) return { colleges: [], collegesBanner: null };
    const [colRes, ovRes] = await Promise.all([
      fetch(`${API_BASE}/public/colleges`, { cache: 'no-store' }),
      fetch(`${API_BASE}/public/overview`, { cache: 'no-store' }),
    ]);
    const colData = colRes.ok ? await colRes.json() : {};
    const ovData = ovRes.ok ? await ovRes.json() : {};
    return {
      colleges: colData?.colleges || [],
      collegesBanner: ovData?.aboutImages?.collegesBanner || null,
    };
  } catch {
    return { colleges: [], collegesBanner: null };
  }
}

export default async function CollegesPage() {
  const { colleges, collegesBanner } = await getCollegesPageData();

  return (
    <div className="pb-20">
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-14 text-white">
        <img
          src={collegesBanner || '/images/hero-banner.jpg'}
          alt="Participating Colleges"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/40" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-[#f3d383]">
            Verified Institutions
          </p>
          <h1 className="font-display text-4xl font-black italic uppercase tracking-tight sm:text-5xl">
            Participating Colleges
          </h1>
          <p className="max-w-2xl text-sm text-neutral-300">
            Search verified colleges and universities on GodLike Warriors, view their Campus Admin,
            and explore active campus rosters.
          </p>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-6xl px-4">
        <CollegeDirectorySection initialColleges={colleges} hideHeading />
      </div>
    </div>
  );
}
