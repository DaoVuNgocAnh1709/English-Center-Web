import Link from "next/link";
import { ArrowRight, Clock, Users } from "lucide-react";

type CourseCardProps = {
  course: {
    slug: string;
    title: string;
    age: string;
    level: string;
    duration: string;
    summary: string;
  };
};

export function CourseCard({ course }: CourseCardProps) {
  return (
    <Link
      href={`/khoa-hoc/${course.slug}`}
      className="hec-card hec-card-hover group flex flex-col justify-between p-6 md:p-7"
    >
      <div>
        <span className="inline-flex rounded-full bg-[var(--brand-red-soft)] px-3 py-1 text-xs font-extrabold text-[var(--brand-red)]">
          {course.level}
        </span>
        <h2 className="mt-4 text-xl font-extrabold text-[var(--brand-blue-dark)] transition-colors group-hover:text-[var(--brand-red)] md:text-2xl">
          {course.title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          {course.summary}
        </p>
      </div>

      <div className="mt-6 border-t border-[var(--line)] pt-4">
        <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Users size={15} className="text-[var(--brand-red)]" />
            {course.age}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock size={15} className="text-[var(--brand-red)]" />
            {course.duration}
          </span>
        </div>
        <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--brand-red)]">
          Xem lộ trình
          <ArrowRight
            size={15}
            className="transition-transform group-hover:translate-x-1"
          />
        </span>
      </div>
    </Link>
  );
}
