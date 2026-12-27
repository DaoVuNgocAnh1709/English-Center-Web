import { Mail, MapPin, Phone } from "lucide-react";
import { LeadForm } from "@/components/marketing/lead-form";
import { PageHero } from "@/components/layout/page-hero";

export const metadata = { title: "Liên hệ và đăng ký tư vấn" };

export default function ContactPage() {
  return (
    <>
      <PageHero
        kicker="Liên hệ"
        title="Bắt đầu bằng một buổi trao đổi phù hợp"
        description="Để lại thông tin để được tư vấn chương trình, kiểm tra đầu vào và lộ trình học tiếng Anh phù hợp nhất."
      />
      <section className="py-10 md:py-14">
        <div className="container-shell grid gap-8 lg:grid-cols-[.78fr_1.22fr]">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
              Thông tin hỗ trợ
            </h2>
            <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
              Đội ngũ tư vấn và giáo viên của HannahCenter luôn sẵn sàng hỗ trợ phụ huynh và học sinh xếp lịch kiểm tra đầu vào miễn phí.
            </p>
            <div className="mt-7 grid gap-4">
              {(
                [
                  [Phone, "Đăng ký tư vấn & hẹn lịch trực tiếp qua biểu mẫu"],
                  [Mail, "lienhe@officestaging.id.vn"],
                  [MapPin, "Hà Nội · Hưng Yên"],
                ] as const
              ).map(([Icon, text]) => (
                <div key={text} className="hec-card flex items-center gap-4 p-5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--brand-red-soft)] text-[var(--brand-red)]">
                    <Icon size={19} />
                  </span>
                  <strong className="text-sm text-[var(--brand-blue-dark)]">
                    {text}
                  </strong>
                </div>
              ))}
            </div>
          </div>
          <div className="hec-card p-6 md:p-9">
            <LeadForm />
          </div>
        </div>
      </section>
    </>
  );
}
