import { Award, BookMarked, Presentation } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { TeacherApplicationForm } from "@/components/marketing/teacher-application-form";

export const metadata = { title: "Đào tạo và tuyển giáo viên" };
export default function TeacherTrainingPage() {
  const items = [
    [
      Presentation,
      "Thiết kế bài giảng",
      "Xây dựng mục tiêu, hoạt động và đánh giá phù hợp từng nhóm học viên.",
    ],
    [
      BookMarked,
      "Phương pháp giảng dạy",
      "Chia sẻ phương pháp giao tiếp, dự án và phản hồi trong lớp học.",
    ],
    [
      Award,
      "Bồi dưỡng chuyên môn",
      "Workshop và kho học liệu cho đội ngũ giáo viên.",
    ],
  ] as const;
  return (
    <>
      <PageHero
        kicker="Đào tạo giáo viên"
        title="Cùng xây dựng đội ngũ giáo viên tiếng Anh"
        description="Tìm hiểu hướng đào tạo, cơ hội giảng dạy tại trung tâm và để lại thông tin nếu bạn muốn ứng tuyển."
      />
      <section className="py-10 md:py-14">
        <div className="container-shell grid gap-10 lg:grid-cols-[.82fr_1.18fr] lg:items-start">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
              Nội dung phát triển chuyên môn
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--muted)]">
              Chương trình tập trung vào năng lực đứng lớp, thiết kế hoạt động và phản hồi học viên trong môi trường thực tế.
            </p>
            <div className="mt-8 divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {items.map(([Icon, title, description]) => (
                <article key={title} className="flex gap-4 py-6">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--brand-red-soft)] text-[var(--brand-red)]">
                    <Icon size={21} />
                  </span>
                  <div>
                    <h3 className="text-lg font-extrabold text-[var(--brand-blue-dark)]">{title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-[var(--muted)]">{description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
          <div className="hec-card p-6 md:p-9 lg:sticky lg:top-24">
            <TeacherApplicationForm />
          </div>
        </div>
      </section>
    </>
  );
}
