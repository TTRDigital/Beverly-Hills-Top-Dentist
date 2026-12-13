import { RichText } from "@/components/ui/RichText";

/**
 * Sections a published TTR OS page addition adds to a page built in code (lib/content-page.ts sectionParas, TTR-3983): each an
 * H2 with its text, lists and cards, in the blog's reading column, before the page's closing band. Nothing when there are none.
 */
export function AddedSections({ sections }: { sections: string[][] }) {
  if (!sections.length) return null;
  return (
    <section className="flow-root bg-paper pb-12 lg:pb-16">
      <div className="container-box">
        <div className="max-w-[720px] text-[17px] leading-[1.75] text-body [&>div:first-child>h2:first-child]:mt-0">
          {sections.map((paras, i) => (
            <RichText key={i} paras={paras} />
          ))}
        </div>
      </div>
    </section>
  );
}
