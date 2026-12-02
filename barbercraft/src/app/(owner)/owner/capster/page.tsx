import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { getCapsterDirectory } from "@/server/services/profiles";
import { StarRatingDisplay } from "@/components/shared/StarRating";
import { SkillChip } from "@/components/shared/Chips";
import { FavoriteCapsterButton } from "@/components/owner/FavoriteCapsterButton";
import { CapsterTierBadge, KycVerifiedBadge } from "@/components/shared/CapsterBadges";
import { getInitials } from "@/lib/format";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const SKILL_OPTIONS = [
  "Skin Fade",
  "Classic Cut",
  "French Crop",
  "Pompadour",
  "Hair Tattoo",
  "Beard Trim",
  "Coloring",
  "Hot Towel Massage",
];

interface PageProps {
  searchParams: Promise<{
    skills?: string | string[];
    minExperience?: string;
    minRating?: string;
    sort?: string;
    tab?: string;
    page?: string;
  }>;
}

export default async function OwnerCapsterDirectoryPage({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.suspendedAt) redirect("/ditangguhkan");
  if (user.role !== "OWNER" && user.role !== "ADMIN") {
    redirect("/capster");
  }

  const activeBranch = await resolveOwnerBranchContext(user);
  const canManageFavorites = Boolean(activeBranch);

  const sp = await searchParams;
  const selectedSkills = Array.isArray(sp.skills)
    ? sp.skills.filter(Boolean)
    : sp.skills
    ? [sp.skills].filter(Boolean)
    : [];
  const minExperience = sp.minExperience ? Math.max(0, parseInt(sp.minExperience, 10) || 0) : undefined;
  const minRating = sp.minRating ? Math.max(0, parseFloat(sp.minRating) || 0) : undefined;
  const sort =
    sp.sort === "experience"
      ? "experience"
      : sp.sort === "best_match"
      ? "best_match"
      : "rating";
  const onlyFavorites = sp.tab === "favorites" && canManageFavorites;
  const page = sp.page ? Math.max(1, parseInt(sp.page, 10) || 1) : 1;

  const result = await getCapsterDirectory(
    {
      userId: user.id,
      role: user.role,
      barberProfileId: activeBranch?.id ?? null,
    },
    {
      skills: selectedSkills,
      minExperience,
      minRating,
      sort,
      onlyFavorites,
      page,
    }
  );

  const buildTabHref = (favoritesMode: boolean) => {
    const q = new URLSearchParams();
    if (favoritesMode) q.set("tab", "favorites");
    selectedSkills.forEach((s) => q.append("skills", s));
    if (minExperience) q.set("minExperience", String(minExperience));
    if (minRating) q.set("minRating", String(minRating));
    if (sort !== "rating") q.set("sort", sort);
    const str = q.toString();
    return str ? `/owner/capster?${str}` : "/owner/capster";
  };

  const buildPageHref = (targetPage: number) => {
    const q = new URLSearchParams();
    if (onlyFavorites) q.set("tab", "favorites");
    selectedSkills.forEach((s) => q.append("skills", s));
    if (minExperience) q.set("minExperience", String(minExperience));
    if (minRating) q.set("minRating", String(minRating));
    if (sort !== "rating") q.set("sort", sort);
    if (targetPage > 1) q.set("page", String(targetPage));
    const str = q.toString();
    return str ? `/owner/capster?${str}` : "/owner/capster";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.directory.title}</h1>
        <p className="text-sm text-[#5C5C5C] mt-1">{copy.directory.subtitle}</p>
      </div>

      {/* Tab Semua Capster vs Capster Langganan Saya */}
      {canManageFavorites && (
        <div className="flex flex-wrap gap-2">
          <Link
            href={buildTabHref(false)}
            className={`px-4 py-2 rounded-[8px] border text-xs font-bold transition-colors ${
              !onlyFavorites
                ? "bg-[#1B1B1B] text-white border-[#1B1B1B]"
                : "bg-white text-[#1B1B1B] border-[#E6DFD3] hover:border-[#1B1B1B]"
            }`}
          >
            {copy.favorites.directoryTabAll}
          </Link>
          <Link
            href={buildTabHref(true)}
            className={`px-4 py-2 rounded-[8px] border text-xs font-bold transition-colors ${
              onlyFavorites
                ? "bg-[#F26B21] text-white border-[#F26B21]"
                : "bg-white text-[#1B1B1B] border-[#E6DFD3] hover:border-[#F26B21]"
            }`}
          >
            {copy.favorites.directoryTabFavorites}
          </Link>
        </div>
      )}

      {/* Filter Bar */}
      <form
        method="GET"
        action="/owner/capster"
        className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 space-y-4"
      >
        {onlyFavorites && <input type="hidden" name="tab" value="favorites" />}
        <div>
          <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-2">
            {copy.directory.filterSkillLabel}
          </label>
          <div className="flex flex-wrap gap-2">
            {SKILL_OPTIONS.map((skill) => {
              const checked = selectedSkills.includes(skill);
              return (
                <label
                  key={skill}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border text-xs font-medium cursor-pointer ${
                    checked
                      ? "bg-[#1B1B1B] text-white border-[#1B1B1B]"
                      : "bg-[#FFF9F0] text-[#1B1B1B] border-[#E6DFD3]"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="skills"
                    value={skill}
                    defaultChecked={checked}
                    className="sr-only"
                  />
                  <span>{skill}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="minExperience"
              className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5"
            >
              {copy.directory.filterMinExpLabel}
            </label>
            <input
              id="minExperience"
              name="minExperience"
              type="number"
              min={0}
              max={50}
              defaultValue={minExperience ?? ""}
              placeholder="Contoh: 2"
              className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-white text-sm text-[#1B1B1B]"
            />
          </div>

          <div>
            <label
              htmlFor="minRating"
              className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5"
            >
              {copy.directory.filterMinRatingLabel}
            </label>
            <select
              id="minRating"
              name="minRating"
              defaultValue={minRating ? String(minRating) : ""}
              className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-white text-sm text-[#1B1B1B]"
            >
              <option value="">Semua rating</option>
              <option value="4.5">4.5 ke atas</option>
              <option value="4">4.0 ke atas</option>
              <option value="3">3.0 ke atas</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="sort"
              className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5"
            >
              {copy.directory.sortLabel}
            </label>
            <select
              id="sort"
              name="sort"
              defaultValue={sort}
              className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-white text-sm text-[#1B1B1B]"
            >
              <option value="rating">{copy.directory.sortRating}</option>
              <option value="best_match">{copy.matchmaking.bestMatchLabel}</option>
              <option value="experience">{copy.directory.sortExperience}</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            className="px-4 py-2 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold cursor-pointer"
          >
            {copy.directory.applyFilterBtn}
          </button>
          <Link
            href="/owner/capster"
            className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-[#1B1B1B] text-xs font-semibold hover:bg-[#FFF9F0]"
          >
            {copy.directory.resetFilterBtn}
          </Link>
        </div>
      </form>

      {/* Grid Kartu Capster */}
      {result.items.length === 0 ? (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-10 text-center space-y-2">
          <p className="text-base font-bold text-[#1B1B1B]">
            {onlyFavorites ? copy.favorites.emptyFavoritesHeading : copy.directory.emptyHeading}
          </p>
          <p className="text-xs text-[#5C5C5C]">
            {onlyFavorites ? copy.favorites.emptyFavoritesHelper : copy.directory.emptyHelper}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {result.items.map((capster) => (
            <div
              key={capster.id}
              className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-full bg-[#FDE8D8] text-[#1B1B1B] border border-[#E6DFD3] flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden">
                    {capster.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={capster.avatarUrl}
                        alt={capster.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{getInitials(capster.name)}</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-[#1B1B1B] truncate">
                        {capster.name}
                      </h2>
                      {capster.isAvailableToday ? (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[11px] font-bold shrink-0">
                          {copy.availability.availableTodayBadge}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#E6DFD3] bg-[#FFF9F0] text-[#5C5C5C] text-[11px] font-semibold shrink-0">
                          {copy.availability.offTodayBadge}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      {capster.averageRating !== null ? (
                        <StarRatingDisplay
                          rating={capster.averageRating}
                          totalReviews={capster.totalReviews}
                        />
                      ) : (
                        <span className="text-xs text-[#5C5C5C]">
                          {copy.directory.noRatingYet}
                        </span>
                      )}
                      {capster.experienceYears !== null && (
                        <span className="text-xs text-[#5C5C5C]">
                          • {capster.experienceYears} {copy.publicProfile.yearsSuffix}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-[6px] border text-[11px] font-bold ${
                          capster.isNewPartner
                            ? "border-[#E6DFD3] bg-[#FFF9F0] text-[#5C5C5C]"
                            : capster.reliabilityScore >= 85
                            ? "border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A]"
                            : capster.reliabilityScore >= 70
                            ? "border-[#F26B21] bg-[#FFF9F0] text-[#F26B21]"
                            : "border-[#C0392B] bg-[#FFF9F0] text-[#C0392B]"
                        }`}
                      >
                        {capster.isNewPartner
                          ? copy.reliability.newPartnerBadge
                          : copy.reliability.scoreBadge(capster.reliabilityScore)}
                      </span>
                      {typeof capster.matchScore === "number" && (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#1B1B1B] bg-[#1B1B1B] text-white text-[11px] font-bold">
                          {copy.matchmaking.matchScoreBadge(capster.matchScore)}
                        </span>
                      )}
                      {capster.isFavorite && (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21] text-[11px] font-bold">
                          {copy.favorites.favoriteBadge}
                        </span>
                      )}
                      <CapsterTierBadge tier={capster.tier} compact />
                      <KycVerifiedBadge kycStatus={capster.kycStatus} compact />
                    </div>
                  </div>
                </div>

                {capster.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {capster.skills.map((skill) => (
                      <SkillChip key={skill} label={skill} className="text-[11px] px-2.5 py-1" />
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#E6DFD3] flex items-center justify-between gap-2 flex-wrap">
                {user.role === "OWNER" ? (
                  <FavoriteCapsterButton
                    capsterProfileId={capster.id}
                    initialIsFavorite={capster.isFavorite}
                    compact
                  />
                ) : (
                  <span />
                )}
                <Link
                  href={`/owner/capster/${capster.id}`}
                  className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-[#1B1B1B] hover:border-[#1B1B1B] text-xs font-bold"
                >
                  {copy.directory.viewProfileBtn}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Paginasi Nomor Halaman */}
      {result.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[#5C5C5C]">
            Halaman {result.page} dari {result.totalPages} ({result.total} capster)
          </span>
          <div className="flex items-center gap-2">
            {result.page > 1 && (
              <Link
                href={buildPageHref(result.page - 1)}
                className="px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-semibold text-[#1B1B1B]"
              >
                {copy.directory.prevPage}
              </Link>
            )}
            {result.page < result.totalPages && (
              <Link
                href={buildPageHref(result.page + 1)}
                className="px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-semibold text-[#1B1B1B]"
              >
                {copy.directory.nextPage}
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

