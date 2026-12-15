import { CourseCard } from "@/components/marketing/course-card";
import { PageHero } from "@/components/layout/page-hero";
import { courses as staticCourses } from "@/lib/site-data";

export const metadata = { title: "Chương trình học" };

type ApiCourse = {
  slug: string;
  title: string;
  ageRange: string;
  level: string | null;
  duration: string | null;
  summary: string;
};

async function loadCourses() {
  const apiUrl = process.env.INTERNAL_API_URL || "http://backend:4000/api";
  try {
    const response = await fetch(`${apiUrl}/courses`, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const data = (await response.json()) as ApiCourse[];
    if (!data.length) return staticCourses;
    return data.map((item) => ({
      slug: item.slug,
      title: item.title,
      age: item.ageRange,
      level: item.level || "Chương trình",
      duration: item.duration || "Theo lộ trình",
      summary: item.summary,
    }));
  } catch {
    return staticCourses;
  }
}

export default async function CoursesPage() {
  const courseList = await loadCourses();
  return (
    <>
      <PageHero
        kicker="Chương trình học"
        title="Lộ trình phù hợp từng giai đoạn"
        description="Từ nền tảng ban đầu đến củng cố học thuật và luyện thi học kỳ, mỗi chương trình đều có mục tiêu rõ ràng."
      />
      <section className="py-10 md:py-14">
        <div className="container-shell">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {courseList.map((course) => (
              <CourseCard key={course.slug} course={course} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
