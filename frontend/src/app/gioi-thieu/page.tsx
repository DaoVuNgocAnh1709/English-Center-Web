import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, HeartHandshake, Route, ShieldCheck } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";

export const metadata = { title: "Về HannahCenter" };

const values = [
  [HeartHandshake, "Thấu hiểu học viên", "Thiết kế trải nghiệm học gần gũi, phù hợp từng độ tuổi từ Tiểu học đến THPT."],
  [Route, "Lộ trình rõ ràng", "Mục tiêu, bài luyện đề và thẻ ôn tập được chia thành các chặng dễ theo dõi."],
  [ShieldCheck, "Vận hành tin cậy", "Tự động lưu tiến độ, bảo mật tài khoản và xây dựng hệ thống ổn định."],
] as const;

export default function AboutPage() {
  return (
    <>
      <PageHero
        kicker="Về HannahCenter"
        title="Một môi trường để học viên tiến bộ bằng sự tự tin"
        description="HannahCenter cùng nền tảng Hannah Tool hướng tới chương trình rõ ràng, trải nghiệm tự học sinh động và sự đồng hành sát sao giữa trung tâm, giáo viên và phụ huynh."
      />
      <section className="py-12 md:py-16">
        <div className="container-shell grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="overflow-hidden rounded-[26px] border-2 border-[var(--line)] shadow-[var(--shadow-card)]">
            <Image
              src="/images/learning-project.png"
              width={1200}
              height={900}
              alt="Hoạt động học tập tại HannahCenter"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <div>
            <h2 className="section-title">
              Học chắc nền tảng,
              <br />
              ứng dụng trong thực tế
            </h2>
            <p className="mt-5 font-semibold leading-8 text-[var(--muted)]">
              HannahCenter hiện phục vụ học viên tại Hà Nội và Hưng Yên. Hệ thống Hannah Tool giúp chuẩn hóa đề luyện trực tuyến, sổ tay câu sai Flashcard 3D, thư viện học liệu và hành trình theo dõi tiến độ.
            </p>
            <div className="mt-6 grid gap-3.5">
              {[
                "Lộ trình phù hợp độ tuổi và mục tiêu từng lớp 1–12",
                "Kho đề luyện tập và tài liệu học tập được tổ chức tập trung",
                "Phụ huynh và giáo viên dễ dàng theo dõi điểm số và tiến bộ",
              ].map((item) => (
                <span key={item} className="flex items-center gap-3 text-sm font-bold text-[var(--brand-blue-dark)]">
                  <Check className="shrink-0 text-[var(--brand-red)]" size={19} />
                  {item}
                </span>
              ))}
            </div>
            <Link href="/lien-he" className="btn-primary mt-8">
              Đăng ký tư vấn <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </section>
      <section className="border-t-2 border-[var(--line)] bg-[var(--surface)]/55 py-14">
        <div className="container-shell grid gap-6 md:grid-cols-3">
          {values.map(([Icon, title, text]) => (
            <article key={title} className="hec-card p-7">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--brand-red-soft)] text-[var(--brand-red)]">
                <Icon size={22} />
              </span>
              <h2 className="mt-5 font-display text-xl font-extrabold text-[var(--brand-blue-dark)]">
                {title}
              </h2>
              <p className="mt-2.5 text-sm font-semibold leading-7 text-[var(--muted)]">
                {text}
              </p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
