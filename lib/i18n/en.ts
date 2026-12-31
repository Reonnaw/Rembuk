import type { StepStatus } from "@/lib/domain/activity";
import type { ProductType } from "@/lib/domain/listing";
import type {
  AgentId,
  DiscussionStatus,
  Objective,
  RecommendationStatus,
  SectionKey,
} from "@/lib/domain/types";

const STATUS: Record<DiscussionStatus, string> = {
  queued: "Waiting for the Orchestrator",
  running: "Agents are working",
  awaiting_artist: "Your turn",
  reported: "Report ready",
  failed: "Stopped by an error",
};

const OUTCOME: Record<RecommendationStatus, string> = {
  pending: "Waiting for your decision",
  accepted: "You accepted this",
  rejected: "You rejected this",
  edited: "You accepted this in your own words",
  rediscuss: "You sent this back to the discussion",
};

const AGENT_TEXT: Record<AgentId, { role: string; about: string; hello: string }> = {
  lumi: {
    role: "Visual Analyst",
    about:
      "Blunt fringe, round glasses, and an empty frame she holds up to check a composition. Leans in before she speaks.",
    hello: "Hi, I'm Lumi. I look at what is in the frame.",
  },
  rana: {
    role: "Art & Aesthetic Critic",
    about:
      "A maroon hijab, one raised eyebrow, and a fan of color swatches. The first to disagree, and warm about it.",
    hello: "Hi, I'm Rana. I ask whether it says what you meant.",
  },
  nara: {
    role: "Market Intelligence Analyst",
    about:
      "Curls, a pencil behind the ear, a clipboard. Solid bars have a source. The dashed bar is still a guess.",
    hello: "Hi, I'm Nara. I look for who might want it.",
  },
  kavi: {
    role: "Creative Business Strategist",
    about:
      "Friday batik in a kawung pattern, short beard, price tag in hand. Waits, listens, then turns it into a plan.",
    hello: "Hi, I'm Kavi. I turn the discussion into a plan.",
  },
};

const OBJECTIVE_TEXT: Record<Objective, { label: string; summary: string; reason: string }> = {
  artwork_evaluation: {
    label: "Artwork Evaluation",
    summary: "A close look at composition, color and style.",
    reason: "An evaluation needs a visual reading and a critique. No market work is required.",
  },
  creative_development: {
    label: "Creative Development",
    summary: "What to push further, and what to leave alone.",
    reason:
      "Lumi and Rana look at what could change. Kavi checks those changes against your desired outcome.",
  },
  market_analysis: {
    label: "Market Analysis",
    summary: "Who might want it, with sources kept apart from guesses.",
    reason:
      "Nara needs Lumi's description of the work before looking at buyers. Kavi turns the result into positioning.",
  },
  prepare_for_selling: {
    label: "Prepare Artwork for Selling",
    summary: "Positioning, price range and a product description.",
    reason: "A listing draws on the visual reading, the critique, the market and the strategy.",
  },
};

const SECTIONS: Record<SectionKey, string> = {
  overview: "Artwork Overview",
  visual_analysis: "Visual Analysis",
  artistic_evaluation: "Artistic Evaluation",
  strengths_weaknesses: "Strengths & Weaknesses",
  improvements: "Suggested Improvements",
  audience: "Target Audience",
  market_insights: "Market Insights",
  business: "Business Recommendations",
  product_description: "Suggested Product Description",
};

/** The shape every language must fill. `Messages` is derived from it. */
export const en = {
  description:
    "A studio where four AI specialists discuss your artwork with you, and you decide what to keep.",
  language: "Language",
  theme: { light: "Light theme", dark: "Dark theme" },
  untitled: "Untitled",
  artist: "Artist",
  optional: "(optional)",
  tryAgain: "Try again",

  titles: {
    login: "Sign in",
    register: "Create an account",
    studio: "Your artworks",
    newSession: "New session",
    artwork: "Artwork record",
    certificate: "Digital certificate",
    discussion: "Discussion room",
    report: "Creative and business report",
    listing: "Listing",
  },

  agents: AGENT_TEXT,
  objectives: OBJECTIVE_TEXT,
  sections: SECTIONS,
  status: STATUS,

  /** Product limits shown next to the feature they apply to. Tests check they stay visible. */
  limitations: {
    critique:
      "AI critique is one interpretation, not a verdict. Taste differs, and you know the work better than any model.",
    market:
      "Market notes depend on the sources available and cannot guarantee a sale. Treat hypotheses as questions to test.",
    hash: "A hash identifies this exact file. It does not prove who made the work or who holds the copyright.",
    origin:
      "No record here, on a blockchain or off it, can show that an uploaded artwork was not taken from someone else.",
    nft: "Owning an NFT is not the same as owning the copyright. Buyers get only the rights your license states.",
    royalties:
      "Resale royalties depend on each marketplace and are not guaranteed. Minting does not guarantee a sale.",
    approval:
      "REMBUK never changes, publishes or mints your artwork unless you approve that specific step.",
  },

  loading: {
    studio: { busy: "Opening your studio", failed: "Your studio could not be opened." },
    form: { busy: "Loading the form", failed: "Could not load the form." },
    artwork: { busy: "Loading this artwork", failed: "Could not load this artwork." },
    artworks: { busy: "Loading your artworks", failed: "Could not load your artworks." },
    certificate: { busy: "Loading the certificate", failed: "Could not load the certificate." },
    discussion: { busy: "Loading the discussion", failed: "Could not load the discussion." },
    report: { busy: "Loading the report", failed: "Could not load the report." },
    listing: { busy: "Loading the listing", failed: "Could not load the listing." },
  },

  landing: {
    signIn: "Sign in",
    headline: "Where art meets perspectives.",
    intro:
      "Bring one artwork. Four AI specialists discuss it, disagree about it, and answer to you. You leave with a report in which every recommendation is yours to accept or refuse.",
    start: "Bring an artwork",
    roomTitle: "Who is in the room",
    roomIntro:
      "Four colleagues around one artwork. Each carries the tool they think with. An Orchestrator calls only the ones your goal needs, and you can call the others yourself.",
    reportTitle: "A report with nine sections",
    answersTitle: "Four answers you can give",
    recordTitle: "Keep a record of the file",
    recordIntro:
      "Register a SHA-256 fingerprint, issue a digital certificate that refers to it, and prepare an NFT if you want one. All three are optional, and the discussion works without them.",
    exampleTitle: "Untitled, with sail",
    exampleRecord: "An example, not a real record.",
    limits: "What REMBUK cannot do, and will not do",
    exampleArtist: "The artist",
    exchange: {
      lumi: "The main subject holds attention, but the space around it is quite wide.",
      rana: "I think that empty space supports the minimal feeling. The colors sit well together too.",
      nara: "Work like this could appeal to people who like minimal decoration. That is a guess so far.",
      kavi: "Then I would position it as wall art, not only as a digital illustration.",
      artist: "I actually wanted this painting to show loneliness, not calm.",
      ranaAgain: "Then I take calm back. The small boat and all that open water do read as lonely.",
    },
    exchangeAbout: "An example exchange about",
    exchangeNote: "After a note from the artist, the agents look at the work again.",
    exampleRecommendation: "Example recommendation",
    proposal: "Position it as wall art, not only as a digital illustration.",
    edited: "Position it as wall art, and say plainly that it is about loneliness.",
    yourAnswer: "Your answer",
    tryOne: "Four answers are open to you. Try one.",
    effects: {
      accept: "The wording is marked as approved.",
      edit: "Your version counts. The agent's wording stays on file next to it.",
      reject: "It is struck from the report and nothing follows from it.",
      rediscuss: "It goes back to the agent who said it, with your question.",
    },
    meet: (name: string) => `Meet ${name}`,
  },

  playback: { startOver: "Start over", pause: "Pause", play: "Play discussion" },

  notFound: {
    title: "There is nothing in this frame.",
    body: "This page does not exist. The link may be old, or the address has a typo.",
    link: "Go to your artworks",
  },

  auth: {
    loginTitle: "Enter your studio",
    registerTitle: "Open a studio",
    login: { submit: "Sign in", ask: "New here?", link: "Create an account" },
    register: { submit: "Create account", ask: "Already have an account?", link: "Sign in" },
    checkInbox: (email: string) =>
      `Check ${email} for a confirmation link. Open it in this browser to enter your studio.`,
    demo: "Demo mode: no account is created. Your artwork and discussions stay in this browser.",
    linkExpired:
      "That link has expired, or it was opened in another browser. Sign in, or register again to get a new one.",
    name: "Artist name",
    nameHint: "Shown on your certificates.",
    email: "Email",
    password: "Password",
    passwordHint: "At least 8 characters.",
    pending: "One moment",
    enterDemo: "Enter the demo studio",
    errors: {
      nameMissing: "Enter the name you want on your work.",
      nameLong: "Use 80 characters or fewer.",
      demoName: "Enter a name of up to 80 characters.",
      email: "Enter a valid email address.",
      passwordMissing: "Enter your password.",
      passwordShort: "Use at least 8 characters.",
      passwordWeak: "Choose a stronger password.",
      notConfirmed: "Confirm your email first. The link is in your inbox.",
      noMatch: "That email and password do not match an account.",
      signInDown: "Sign-in is not available right now. Try again in a minute.",
      registerDown: "The account could not be created. Try again in a minute.",
      demoOff: "Demo mode is off.",
    },
  },

  studio: {
    nav: "Studio",
    artworks: "Your artworks",
    newSession: "New session",
    signOut: "Sign out",
    demoMode: "Demo mode.",
    localOnly: "Your work is saved in this browser only.",
    scripted:
      "The agents are scripted: they fill templates with your input and pixel measurements. No AI model is connected.",
  },

  catalogue: {
    title: "What are we looking at today?",
    intro: "Pick what you want from the discussion. The right people will be at the table.",
    empty: "Nothing here yet. Bring one artwork and the discussion starts from there.",
    add: "Bring an artwork",
    record: "Record and verification",
    noDiscussion: "No discussion yet",
    start: "Start a discussion",
    open: "Open the discussion",
    decisionsOpen: (open: number, total: number) => `${open} of ${total} decisions open`,
    decisionsDone: "All decisions made",
    review: "Review the report",
    read: "Read the report",
    certificate: "Certificate issued",
    fingerprint: "Fingerprint registered",
    noFingerprint: "No fingerprint",
  },

  artwork: {
    imageFailed: "The image could not be loaded.",
    alt: (title: string) => `Artwork: ${title}`,
    number: (value: string) => `No. ${value}`,
    discussions: "Discussions",
    another: "Start another discussion",
  },

  session: {
    title: "Bring a piece to the room",
    again: "Start another discussion",
    image: "Artwork image",
    preview: "Preview of the file you chose",
    choose: "Choose a file",
    drop: "or drop it here",
    replace: "Choose again to replace it.",
    formats: "PNG, JPEG or WebP, up to 10 MB. The file is stored unchanged.",
    name: "Title",
    description: "Description",
    descriptionHint: "Medium, size, series, or anything the image does not show.",
    objective: "What should the discussion work toward?",
    calls: (names: string) => `Usually calls ${names}.`,
    intention: "Your intention",
    intentionHint:
      "What should someone feel or understand? The agents read the work against this.",
    outcome: "Desired outcome",
    outcomeHint: "For example: finish it for a group show, or sell a small print run.",
    imageMissing: "Add an image of the artwork.",
    intentionMissing: "Say what you meant. One sentence is enough.",
    outcomeMissing: "Say what you want to come out of this.",
    language: "The agents answer in English. The language of a discussion cannot be changed later.",
    failed: "Your session was not started.",
    saving: "Saving your artwork",
    submit: "Open the discussion",
  },

  room: {
    label: "The room",
    said: "What was said",
    log: "Discussion",
    interrupted:
      "This run was started somewhere else, or its tab was closed. Replies so far are saved. Continue only if no other tab is running it.",
    stopped: "The agents stopped before finishing. Replies so far are saved.",
    resume: "Continue the discussion",
    retryAfter: (seconds: number) => `Wait about ${seconds} seconds before you continue.`,
    artwork: "The artwork",
    intention: "Your intention",
    outcome: "Desired outcome",
    captionWorking: "Working",
    captionNotCalled: "Not called",
    captionAnswered: "Answered",
    captionNext: "Next",
    speaking: (name: string) => `${name} is speaking`,
    working: (name: string) => `${name} is working`,
    paused: "Paused",
    planning: "The Orchestrator is choosing who to call.",
    say: "Say something to the room",
    placeholder: "Tell them what you meant",
    who: "Who should answer? Leave this empty and the Orchestrator decides.",
    notSent: "Your note was not sent.",
    sending: "Sending",
    send: "Say it",
    after: "They stop, look at the work again, and answer you.",
    reportFailed: "The report was not created.",
    readReport: (version: number) => `Read report version ${version}`,
    writing: "Writing the report",
    createVersion: (version: number) => `Create report version ${version}`,
    create: "Create the report",
  },

  server: {
    waking: "The server is waking up. This can take about a minute.",
    unavailable: "The server cannot be reached. Try again later.",
  },

  activity: {
    title: "What the agents are doing",
    status: { waiting: "Waiting", working: "Working", done: "Done", failed: "Failed" } as Record<
      StepStatus,
      string
    >,
    after: (names: string) => `Starts after ${names}.`,
    search: (name: string) => `${name} is searching for: `,
    searchAgain: (name: string) => `${name} is searching again for: `,
    readImage: (name: string) => `${name} is reading the image`,
    calculate: (name: string, count: number) =>
      `${name} is working out a price range from ${count} comparable listings`,
    propose: (name: string) => `${name} is preparing a listing`,
    otherTool: (name: string) => `${name} is using a tool`,
    pending: "In progress",
    stopped: "Stopped before it finished.",
    failed: "Failed.",
    cached: "(saved from an earlier search)",
  },

  listing: {
    cardTitle: "Kavi's listing proposal",
    loadFailed: "The listing proposal could not be loaded.",
    tryAgain: "Try again",
    state: {
      draft: "A draft. Nothing is public.",
      approved: "Approved, but not public yet.",
      live: "Public. Anyone with the link can open it.",
      withdrawn: "Withdrawn. The page is no longer public.",
      rejected: "You rejected this proposal. Nothing is public.",
    },
    stepsLabel: "Steps to a public page",
    steps: ["Price and contact", "Approve", "Publish"],
    stepDone: "done",
    missing: "Not filled in yet",
    mock: "Example with mock data, not a real offer.",
    title: "Title",
    artist: "Artist name",
    description: "Description",
    price: "Price",
    priceHint: "You set the price. The agents never do.",
    priceReads: (price: string) => `Shown as ${price}`,
    currency: "Currency",
    range: (low: string, high: string, count: number) =>
      `Asking prices of ${count} comparable listings: ${low} to ${high}. These are not sale prices.`,
    productType: "Product type",
    productTypes: {
      print: "Print",
      digital_download: "Digital download",
      sticker: "Sticker",
      merchandise: "Merchandise",
      commission: "Commission",
    } as Record<ProductType, string>,
    license: "License",
    licenseHint: "What a buyer is allowed to do.",
    tags: "Tags",
    tagsHint: "Separate them with commas. Up to 20.",
    contact: "Contact",
    contactHint: "One https link or one email address where buyers can reach you.",
    contactNotice:
      "This contact will be public on the listing page. Anyone can see and save it.",
    errors: {
      empty: "Fill this in.",
      priceMissing: "Enter a price.",
      price: "Enter an amount above zero, for example 150,000 or 12.50.",
      contactMissing: "Enter one contact.",
      contact: "Use one link that starts with https:// or one email address.",
      tags: "Use up to 20 tags of at most 40 characters.",
    },
    editTitle: "Change the listing",
    complete: "Fill in the listing",
    edit: "Change the listing",
    save: "Save this version",
    saving: "Saving",
    saveNote: "Saving makes a new version. An earlier approval no longer counts.",
    cancel: "Cancel",
    notSaved: "Your changes were not saved.",
    running: "The agents are working. You can decide when they are done.",
    otherLive: "This artwork already has a public listing. Withdraw it before you publish this one.",
    expired: "This proposal has expired. Save it again to approve it.",
    approveNote:
      "Check the image and every line above. You approve exactly this version, for 24 hours. Approving does not publish it.",
    approve: "Approve this version",
    working: "One moment",
    approvedNote: "You approved this version.",
    publishNote:
      "Publishing opens a public page on REMBUK with a reduced copy of the image. There is no payment on REMBUK. Buyers reach you through your contact.",
    publish: "Publish the page",
    publishing: "Publishing",
    reject: "Reject",
    reuse: "Change and propose again",
    openPage: "Open the public page",
    publicPage: "Public listing",
    publishedAt: (time: string) => `Published ${time}`,
    imageAlt: (title: string) => `Artwork: ${title}`,
    noImage: "No image is available.",
    noPayment: "REMBUK takes no payment and no orders. Arrange everything with the artist through the contact above.",
    demoOnly: "Demo mode: this page only opens in this browser.",
    goneTitle: "This listing is not public.",
    goneBody: "The artist may have withdrawn it, or the link is incomplete.",
    withdraw: "Withdraw the listing",
    withdrawAsk: "The page stops being public at once. Copies that others saved stay with them.",
    withdrawYes: "Yes, withdraw it",
    withdrawNo: "Keep it public",
    withdrawing: "Withdrawing",
    imageLeft: "The page is gone, but its image copy could not be deleted. Withdraw once more to delete it.",
  },

  market: {
    retrieved: "Retrieved market data",
    retrievedAt: (time: string) => `retrieved ${time}`,
    nothing: "Nothing was retrieved.",
    hypotheses: "Hypotheses, not verified",
    none: "None in this reply.",
  },

  report: {
    title: "Creative & Business Report",
    none: "No report yet",
    noneBody: "A report is written from the discussion, once the agents have given their reading.",
    toDiscussion: "Go to the discussion",
    sections: "Report sections",
    decided: (done: number, total: number) => `${done} of ${total} decisions made`,
    versionLabel: "Version",
    version: (version: number) => `version ${version}`,
    versionOption: (version: number, latest: boolean) =>
      `Version ${version}${latest ? " (latest)" : ""}`,
    back: "Back to the discussion",
    earlier: (latest: number) =>
      `This is an earlier version. Its decisions are closed. Work on version ${latest} instead.`,
    wentOn: "The discussion went on after this version.",
    returnToRoom: "Return to the room",
    toCreate: (version: number) => `to read the answers and create version ${version}.`,
    verify: "Continue to verification",
    verifyNote: "Optional. Your decisions are saved as you make them.",
    notCovered: "Not covered in this session.",
    ask: (names: string) => `Ask ${names} in the discussion`,
    toAdd: "to add it to the next version.",
  },

  recommendation: {
    outcome: OUTCOME,
    subject: (agent: string, text: string) => `${agent}'s recommendation: ${text}`,
    original: (agent: string) => `${agent}'s original wording`,
    yourVersion: "Your version",
    question: (agent: string) => `What do you want to ask ${agent}?`,
    save: "Save my version",
    send: (agent: string) => `Send to ${agent}`,
    cancel: "Cancel",
    accept: "Accept",
    edit: "Edit",
    reject: "Reject",
    rediscuss: "Discuss again",
    change: "Change decision",
    changeOn: (subject: string) => `Change decision on ${subject}`,
    /** Opens the artist's message when a recommendation goes back to its agent. */
    about: (text: string) => `About this recommendation: "${text}"`,
  },

  verification: {
    title: "Verification",
    intro: "Three optional records. Each one starts only when you ask for it.",
    fingerprint: "Fingerprint",
    certificate: "Digital certificate",
    blockchain: "Blockchain",
    hashIntro:
      "REMBUK computes a SHA-256 hash of your original file and records it with the time.",
    computing: "Computing the hash",
    register: "Register fingerprint",
    registered: (algorithm: string, time: string) => `${algorithm}, registered ${time}.`,
    confirmed: "Computed in your browser and confirmed on the server.",
    browserOnly: "Computed in your browser only.",
    compare: "Check another file against this fingerprint",
    same: (file: string) => `${file} is the same file, byte for byte.`,
    different: (file: string) =>
      `${file} is a different file. Resaving or exporting an image also changes its hash.`,
    issued: (time: string, name: string) => `Issued ${time} to ${name}`,
    openCertificate: "Open the certificate",
    certificateNeedsHash: "Register the fingerprint first. The certificate refers to it.",
    certificateName: "Artist name on the certificate",
    certificateHint: "A certificate cannot be changed after it is issued.",
    certificateFailed: "The certificate was not issued.",
    issuing: "Issuing",
    issue: "Issue certificate",
    chainNeedsHash:
      "Register the fingerprint first. Nothing else in REMBUK depends on a blockchain.",
    hashRecord: "Hash record",
    recording: "Recording",
    record: "Record this hash",
    walletFirst: "Connect a wallet to record this hash",
    simulated: "Simulated. No transaction was sent.",
  },

  wallet: {
    connected: "Wallet connected",
    none: "No wallet connected",
    connecting: "Connecting",
    connect: "Connect wallet",
    simulated:
      "The blockchain module is not connected yet. Everything in this block is simulated.",
    failed: "The wallet was not connected.",
  },

  mint: {
    title: "Prepare an NFT",
    close: "Close",
    name: "Name",
    description: "Description",
    descriptionHint: "Filled in with the product description you approved.",
    license: "License",
    licenseHint: "This is what a buyer is allowed to do.",
    chooseLicense: "Choose a license",
    licenses: [
      "All rights reserved, personal display only",
      "CC BY 4.0",
      "CC BY-NC 4.0",
      "CC BY-NC-ND 4.0",
      "CC0 1.0, no rights reserved",
    ],
    fingerprint: "File fingerprint",
    approval: "Your approval",
    rights: "I made this work, or I hold the rights to mint it.",
    reviewed: "I checked the name, description and license above.",
    approve: "I approve minting this artwork as an NFT.",
    walletFirst: "Connect a wallet first",
    pending: "Minting",
    simulate: "Simulate the mint",
    submit: "Mint this artwork",
  },

  certificate: {
    none: "No certificate yet",
    noneBody: "Register the fingerprint, then issue a certificate from the record.",
    toRecord: "Go to the artwork record",
    back: "Back to the artwork record",
    print: "Print or save as PDF",
    title: "Digital Certificate",
    artworkId: "Artwork ID",
    wallet: "Artist wallet",
    notLinked: "Not linked",
    registered: "Fingerprint registered",
    issued: "Certificate issued",
    chain: "Blockchain record",
    simulated: "Simulated, no transaction was sent.",
    noChain: "None",
    fingerprintOf: (algorithm: string) => `${algorithm} fingerprint of the original file`,
  },

  errors: {
    unknown: (detail: string) => `Something went wrong. Try again.${detail && ` (${detail})`}`,
    storage: (detail: string) => `Your data could not be read or saved. (${detail})`,
    notYours: "It does not exist, or it belongs to another account.",
    noArtwork: "This artwork does not exist, or it belongs to another account.",
    noDiscussion: "This discussion does not exist, or it belongs to another account.",
    artworkMissing: "Its artwork is missing.",
    fileMissing: "The artwork file is missing from this browser.",
    browserSave: "The browser could not save your work.",
    fileType: "Use a PNG, JPEG or WebP file.",
    fileSize: "This file is larger than 10 MB.",
    fileUnreadable: "This file could not be opened as an image.",
    transition: (from: DiscussionStatus, to: DiscussionStatus) =>
      `The discussion cannot go from "${STATUS[from]}" to "${STATUS[to]}".`,
    decided: (status: RecommendationStatus) =>
      `This recommendation is already decided: ${OUTCOME[status]}.`,
    emptyEdit: "Write your version before saving the edit.",
    newerReport: "A newer report exists. Make your decisions there.",
    recommendationGone: "This recommendation is no longer in the report.",
    emptyQuestion: "Write what you want to discuss.",
    reportFormat: "The report came back in a format REMBUK cannot read.",
    agentStatus: (status: number) => `The agent service answered with status ${status}.`,
    agentUnreachable: "The agent service could not be reached. Check your connection and try again.",
    agentFailed: "The agents reported an error.",
    serverUnavailable: "The server cannot be reached. Try again later.",
    listingFormat: "The listing came back in a format REMBUK cannot read.",
    agentClosed: "The connection closed before the agents finished.",
    hashMismatch:
      "The browser and the server got different hashes. Nothing was registered.",
    mintApproval: "Minting needs your explicit approval.",
    receiptNotSaved: (reference: string) =>
      `The transaction went through, but REMBUK could not save it. Keep this reference: ${reference}`,
    serverCheck: (detail: string) => `The server check failed. ${detail}`,
  },

  fingerprintApi: {
    demo: "Demo mode has no stored files.",
    invalidId: "artwork_id must be a UUID.",
    signIn: "Sign in first.",
    notFound: "Artwork not found.",
    unreadable: "The file could not be read.",
  },
};

export type Messages = typeof en;
