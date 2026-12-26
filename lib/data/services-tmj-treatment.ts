/*
 * TMJ Treatment, at /services/restorative-dentistry/tmj-treatment/, with the words the practice approved. Same template as the
 * other service pages. Every photo shows the studio's own rooms and equipment; none shows a patient.
 */
import type { Service } from "../types";
import { images } from "./images.ts";

export const tmjTreatment: Service = {
  slug: "tmj-treatment",
  title: "TMJ Treatment",
  category: "restorative-dentistry",
  order: 14.1,
  sections: [
    {
      _type: "hero",
      heading: "TMJ Treatment in Beverly Hills",
      subheading: "Restorative Dentistry",
      text: ["Assessment and treatment for jaw pain, clicking and the headaches that come with it. Diagnosis first, then the most conservative treatment that addresses the cause."],
      image: images.lobbyRoundTableWide,
      overlay: "left",
      overlayOpacity: 0.7,
      textMaxWidth: 630,
    },
    {
      _type: "textBand",
      heading: "Treatment Planned From the Cause",
      text: [
        "Jaw pain, clicking, headaches on waking and worn teeth can all point to a bite or jaw joint problem.",
        "Dr. Shir screens for TMJ and TMD as part of your whole-health picture and plans treatment from the cause, not just the symptom. Dr. Charlton's training also includes TMJ therapy.",
      ],
      tone: "light",
    },
    {
      _type: "accordionFeature",
      heading: "Signs Worth Asking About",
      text: ["Any of these is a reason to ask, not a diagnosis. Only an exam can tell what is going on."],
      image: images.treatmentRoomSmileWide,
      items: [
        { title: "A Jaw That Aches in the Morning", body: ["Jaw muscles that ache when you wake and loosen through the day can be a sign of clenching overnight."] },
        { title: "Headaches on Waking", body: ["Headaches at the temples when you wake can show up with clenching, because the muscle that closes your jaw sits there."] },
        { title: "Clicking or a Tired Jaw Joint", body: ["Clicking when you open, difficulty opening wide first thing, or a jaw that feels tired by mid-morning."] },
        { title: "Pain When You Chew", body: ["Pain in the jaw when you chew can trace back to the jaw joint and the bite."] },
        { title: "Worn or Flattened Teeth", body: ["Teeth that look flatter, shorter or chipped can be a sign of grinding, which a dentist may notice at a checkup."] },
      ],
      textMaxWidth: 814,
    },
    {
      _type: "cardPair",
      heading: "How the Picture Comes Together",
      text: ["Grinding, jaw joint problems and sleep can overlap, so they are assessed together."],
      cards: [
        {
          image: images.cbctScanner,
          title: "JAW JOINT IMAGING:",
          text: [
            "For TMJ cases where the picture is unclear, the joint structures can be viewed in three dimensions with our [in-house CT scanning](/services/dental-technology/ct-scans/), rather than inferred from symptoms alone. A scan is taken only when the exam shows it would help.",
          ],
        },
        {
          image: images.treatmentChair,
          title: "GRINDING AND SLEEP:",
          text: [
            "If you clench or grind, a custom [night guard](/services/preventive-dentistry/night-guards/) may be part of the plan. The studio also offers [sleep apnea treatment](/services/preventive-dentistry/sleep-apnea-treatment/), so if the exam points that way, it can be discussed in the same office.",
          ],
        },
      ],
    },
    {
      _type: "steps",
      heading: "How TMJ Care Works at the Studio",
      text: ["Diagnosis first, then the most conservative treatment that addresses the cause."],
      items: [
        { title: "We Listen and Examine", text: "Your dentist asks about your jaw, your mornings and your sleep, and examines your teeth, bite and jaw.", icon: images.stepConsultation },
        { title: "Imaging When It Helps", text: "Digital X-rays, and a 3D CT scan in the studio when the picture is unclear.", icon: images.stepPreparation },
        { title: "We Find the Cause", text: "Bite, grinding, the jaw joint and sleep are looked at together, not one at a time.", icon: images.stepTreatment },
        { title: "A Conservative Plan", text: "Your dentist explains your options, starting with the most conservative one that addresses the cause.", icon: images.stepAftercare },
      ],
    },
    {
      _type: "imageBand",
      heading: "Let Us Look at Your Jaw",
      text: [
        "If your jaw clicks, aches in the morning or makes chewing uncomfortable, tell us what you are noticing at your first visit and we will talk through your options. Book an appointment with our team.",
      ],
      image: images.treatmentRoomsHallway,
      overlay: "left",
      overlayOpacity: 0.69,
      textMaxWidth: 728,
    },
    {
      _type: "faq",
      heading: "Frequently Asked Questions About TMJ Treatment",
      text: ["The questions patients ask most often, answered plainly."],
      items: [
        {
          question: "Do you treat TMJ problems?",
          answer: ["Yes. TMJ care is among the services we offer. Tell us what you are noticing at your first visit and we will talk through your options."],
        },
        {
          question: "What is the TMJ?",
          answer: ["The TMJ is your jaw joint, just in front of each ear. TMD is the name for problems with that joint and the muscles around it."],
        },
        {
          question: "Will a night guard help my jaw?",
          answer: [
            "A guard protects your teeth from the contact when you clench or grind. It does not promise that you will stop clenching. That is why we also look at what may be behind it, and keep checking your guard and your teeth at your regular visits.",
          ],
        },
        {
          question: "Do I need a 3D scan for TMJ?",
          answer: ["Not always. Where the picture is unclear, the jaw joint can be viewed in three dimensions in the studio. Your dentist decides after an exam whether a scan will help your care."],
        },
        {
          question: "Is TMJ treatment covered by insurance?",
          answer: ["The studio does not list TMJ insurance details or fees online. Coverage depends on your own plan, so check your benefits and ask the office what information they can share when you book."],
        },
      ],
    },
  ],
  seo: {
    title: "TMJ Treatment in Beverly Hills | Beverly Hills Dental Arts Studio",
    description: "TMJ treatment in Beverly Hills for jaw pain, clicking and morning headaches. Diagnosis first, with in-house CT scanning when it helps. Call 310.274.7005.",
  },
};
