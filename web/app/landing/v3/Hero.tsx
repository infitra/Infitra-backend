import type { FoundingMember } from "@/app/components/FoundingCard";
import { FoundingCard } from "@/app/components/FoundingCard";
import { ApplyCTA } from "../ui";
import { HeroCards } from "./HeroCards";
import { TwoDoors } from "./TwoDoors";

/**
 * M1 · THE STAGE (12 Sep 2026): the dark hero, and the network inside it.
 *
 * The whole pitch is here now, in one movement: what the thing is, who it is
 * for and what each of them gets, what they keep, the network building up,
 * the people already in it, and the ask. Everything under it is the demo.
 *
 * Dark, because the cream cards have to pop off it, and because the page then
 * breathes dark, light, dark, light. The waves are the original paths with
 * the stops pulled down, never redrawn.
 *
 * The invitation comes before the faces and the ask after them, never the
 * other way around: the faces mean nothing until the reader knows why they
 * would want to be among them. While no profile is public the band is simply
 * absent; the invitation line carries the state on its own, which is why
 * there is no pill saying the same thing two hundred pixels above it.
 */
const CREAM = "#F2EFE8";
const CREAM_MUTED = "rgba(242,239,232,0.78)";
const CYAN_BRIGHT = "#9CF0FF";
const ORANGE = "#FF6130";

/** The tension, one whole line per colour. Cyan-bright, not the light page's
 *  cyan: #0891b2 goes muddy on teal. */
function Headline() {
  return (
    <h1
      className="font-headline tracking-tight leading-[1.12] mb-7"
      style={{ color: CREAM, fontWeight: 600, letterSpacing: "-0.025em", fontSize: "clamp(2rem, 4.6vw, 3.5rem)" }}
    >
      <span className="block" style={{ color: ORANGE, fontWeight: 700 }}>Offer more</span>
      <span className="block" style={{ color: CYAN_BRIGHT, fontWeight: 700 }}>without becoming everything.</span>
    </h1>
  );
}

/** The claim, then one short clarifier under it. Two sizes, so the eye takes
 *  the first in one beat and the second as the footnote it is. */
function Punch() {
  return (
    <>
      <p
        data-definition
        className="text-lg md:text-xl lg:text-[22px] leading-relaxed max-w-3xl"
        style={{ color: CREAM, fontWeight: 600 }}
      >
        INFITRA makes professional collaboration in fitness and health easy.
      </p>
      <p className="text-[15px] md:text-base leading-relaxed max-w-xl mt-3.5" style={{ color: CREAM_MUTED }}>
        Experts, studios and gyms create live experiences together that none
        could run alone.
      </p>
    </>
  );
}

/** The turn from explanation to invitation, right before the faces. */
function Invite() {
  return (
    <div data-invite className="mb-6">
      <p className="text-[17px] md:text-xl leading-snug font-headline" style={{ color: CREAM, fontWeight: 600 }}>
        The founding network is taking shape.
      </p>
      <p
        className="text-[17px] md:text-xl leading-snug font-headline mt-1"
        style={{ color: CYAN_BRIGHT, fontWeight: 700, letterSpacing: "-0.02em" }}
      >
        Ready to collaborate?
      </p>
    </div>
  );
}

/** ApplyCTA's own micro is slate, tuned for cream grounds, so the stage
 *  writes its own. */
function Ask() {
  return (
    <div className="flex flex-col items-center">
      <ApplyCTA xl label="Join the founding network" />
      <p className="text-xs tracking-wide mt-4" style={{ color: CREAM_MUTED }}>
        Invite only. Apply, and if it fits, your personal invitation follows.
      </p>
    </div>
  );
}

/** An opened card, as the public sees it: the face only (the public reader
 *  returns nothing else), and the way in to the full cards (12 Nov 2026). */
function PublicCard({ m }: { m: FoundingMember }) {
  return (
    <div className="flex flex-col gap-3">
      <FoundingCard m={m} />
      <div
        className="rounded-[24px] px-6 py-5 text-center"
        style={{ backgroundColor: CREAM, border: "1px solid rgba(15,34,41,0.07)" }}
      >
        <p className="text-[15px] leading-relaxed mb-4" style={{ color: "#475569" }}>
          Inside the founding network, members see each other&apos;s full profiles: their expertise in detail, background and certifications, and who they would want next to them.
        </p>
        <ApplyCTA small label="Join the founding network" />
      </div>
    </div>
  );
}

export function Hero({ members }: { members: FoundingMember[] }) {
  // Every public member: the band loops, so it holds any number. A cap here
  // hid the 7th member from the landing while /founding-network showed her.
  const shown = members;
  const showCards = shown.length > 0;

  return (
    // svh so the centred content fits the VISIBLE viewport on phones, not the
    // taller vh box hidden behind the URL bar.
    <section
      id="stage"
      className="relative min-h-svh flex flex-col justify-center pt-20 pb-14"
    >
      <div className="relative z-10 w-full">
        <div className="max-w-4xl mx-auto w-full px-6 flex flex-col items-center text-center">
          <Headline />
          <Punch />
        </div>

        <div className="px-6 mt-8 md:mt-10">
          <TwoDoors />
        </div>

        <div className="max-w-4xl mx-auto w-full px-6 mt-10 md:mt-12 flex flex-col items-center text-center">
          <Invite />
        </div>

        {showCards && (
          <HeroCards
            members={shown}
            cards={shown.map((m) => (
              <PublicCard key={m.id} m={m} />
            ))}
          />
        )}

        <div className="px-6 mt-8">
          <Ask />
        </div>
      </div>
    </section>
  );
}
