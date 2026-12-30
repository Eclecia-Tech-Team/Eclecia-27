/**
 * The starting list for /team, from the Eclecia 2027 team list.
 *
 * Once it has been brought into the panel (Admin, Team page) the database is
 * what the site shows, and edits here change nothing. Phone numbers and college
 * mail ids are in the original sheet and stay out of here on purpose:
 * everything in this file is public.
 */
export interface TeamPerson {
  name: string;
  role: string;
  /** Square-ish image, ideally Cloudinary WebP. Leave out and the box stays curtained, with initials. */
  photo?: string;
  /** One line in their own words. */
  line?: string;
  /** Department and year, e.g. "CSE, 3rd year". */
  study?: string;
  instagram?: string;
  linkedin?: string;
  email?: string;
}

export interface TeamGroup {
  slug: string;
  name: string;
  /** What this team actually does, in one plain sentence. */
  about: string;
  heads: TeamPerson[];
  leads: TeamPerson[];
  members: TeamPerson[];
}

/** Photos, quotes and links, by name exactly as listed below. */
const EXTRAS: Record<string, Partial<TeamPerson>> = {
  // "Name": { photo: "https://res.cloudinary.com/...", line: "...", instagram: "https://...", linkedin: "https://..." },
  "Arnab Sengupta": { line: "Just script it." },
};

/** Rows are "Name | study", or "Name | study | role" where the role differs from the rest. */
const people = (role: string, rows: string[]): TeamPerson[] =>
  rows.map((row) => {
    const [name, study, own] = row.split(" | ");
    return { name, study, role: own ?? role, ...EXTRAS[name] };
  });

/** Storeys from the top of the building down. */
export const TEAM_GROUPS: TeamGroup[] = [
  {
    slug: "tech",
    name: "Tech",
    about: "Built this website. Will be at the gate, scanning your pass with it.",
    heads: people("Tech head", [
      "Ashmit Paul | CSE, 4th year",
      "Arnab Sengupta | CSE (AIML), 4th year",
      "Aryan Ghosh | CSE, 4th year",
      "Sachindra Kumar Singh | CSE, 4th year",
    ]),
    leads: people("Tech lead", [
      "Sagnik Basak | CSE, 4th year",
      "Sayan Adhikary | CSE, 4th year",
      "Aishi Mukhopadhyay | ECE, 4th year",
      "Rittik Kumar Gupta | CSE, 4th year",
    ]),
    members: people("Tech team", [
      "Imran Nazir | CSE (IoT), 3rd year",
      "Harsh Raj | CSE (IoT), 3rd year",
      "Bhoomi Ladia | CSE (AIML), 3rd year",
      "Aashi Kaur | CSE (AIML), 3rd year",
    ]),
  },
  {
    slug: "events",
    name: "Events",
    about: "Rules, judges, timings, and the person running past you with a walkie-talkie.",
    heads: people("Event head", [
      "Anubhuti Saha | ME, 4th year",
      "Avijnan Purkait | CSE (AIML), 4th year",
      "Devayanee Gupta | CSE, 4th year",
      "Nousin Dia | BT, 4th year",
      "Poulami Chowdhury | AEIE, 4th year",
      "Mrittika Kargupta | MCA, 2nd year",
    ]),
    leads: [],
    members: people("Event coordinator", [
      "Saikat Kumar Sana | ECE, 4th year | Resonance coordinator",
      "Arka Nandi | CSE, 4th year | Resonance coordinator",
      "Nilankur Laskar | ECE, 3rd year | Resonance coordinator",
      "Shrija Bhukta | ECE, 3rd year | Ghungroo coordinator",
      "Sneha Bera | ME, 3rd year | Ghungroo coordinator",
      "Nishik Kar | CSE, 4th year | Anubhav coordinator",
      "Soham Chattopadhyay | ECE, 4th year | Anubhav coordinator",
      "Vandita Venkatesh | CSE (DS), 2nd year | HFC coordinator",
      "Bengal Hansda | CSE (DS), 3rd year | Pravasana coordinator",
      "Nilanjan Sau | CSE, 3rd year | Pravasana coordinator",
      "Pramadrija Chatterjee | AEIE, 4th year | Anahita coordinator",
      "Abhirup Bhattacharya | ME, 4th year | Anahita coordinator",
      "Suryatapa Biswas | BT, 4th year | News Club coordinator",
      "Ayan Sen Choudhury | ME, 3rd year | News Club coordinator",
      "Indumoulika Ghosh | BT, 3rd year | Debsoc coordinator",
      "Srijita Maity | EE, 3rd year | Atmadweep coordinator",
      "Moyinaak Dutta | ECE, 3rd year | Zubaan coordinator",
    ]),
  },
  {
    slug: "sponsorship",
    name: "Sponsorship",
    about: "The reason there is a stage to stand on.",
    heads: people("Sponsorship head", [
      "Sayandeep Roy | BT, 4th year",
      "Dipanjan Pal | ECE, 4th year",
      "Pawas Bhardwaj | CSE (DS), 4th year",
      "Nikhil Raj | CSE, 4th year",
    ]),
    leads: people("Sponsorship lead", [
      "Nirmalya Sen | CE, 4th year",
      "Sankhayan Dutta | ECE, 4th year",
      "Samota Kundu | ECE, 4th year",
      "Shambaditya Sarkar | CSE, 4th year",
      "Smit Kumar | CSE, 4th year",
    ]),
    members: people("Sponsorship team", [
      "Angshuman Sarkar | ECE, 3rd year",
      "Sania Parvin | BT, 2nd year",
      "Sohom Pal | CSE, 3rd year",
      "Sobhan Roy | EE, 4th year",
      "Sinjinee Chakravarty | AEIE, 3rd year",
      "Snehargha Chakraborty | ECE, 3rd year",
      "Anusmriti Sinha Roy | CSE (IoT), 3rd year",
      "Debangshi Chakraborty | ECE, 3rd year",
    ]),
  },
  {
    slug: "finance",
    name: "Finance",
    about: "Every bill, and everyone asking about a bill.",
    heads: people("Finance head", [
      "Sharanya Sengupta | BT, 4th year",
      "Satyam Singh | EE, 4th year",
      "Anirban Chandra | ECE, 4th year",
    ]),
    leads: [],
    members: [],
  },
  {
    slug: "design",
    name: "Design",
    about: "If it is printed, posted or pinned up, it started here.",
    heads: people("Design head", [
      "Suchana Maity | CE, 4th year",
    ]),
    leads: people("Design lead", [
      "Tiasha Ganguly | CSE, 4th year",
      "Aranya Basu | CSE, 4th year",
      "Srijit Roy | CSE, 4th year",
    ]),
    members: people("Design team", [
      "Sanket Dasgupta | CSE (DS), 2nd year",
      "Indranil Dey | IT, 3rd year",
      "Priyanshu Das | ECE, 2nd year",
      "Koushik Prasad | ECE, 2nd year",
      "Roopkatha Ghosh | ECE, 3rd year",
      "Sankhadip Santra | CSE, 3rd year",
      "Bidisha Sinha | ECE, 3rd year",
      "Aarshi Ganguly | ECE, 3rd year",
      "Vinayak Chandra | CSBS, 4th year",
      "Anvesha | AEIE, 3rd year",
      "Shiuli Samanta | BT, 2nd year",
      "Soham Bhattacharyya | CSE, 2nd year",
    ]),
  },
  {
    slug: "social-media",
    name: "Social media",
    about: "The posts, the stories, the replies.",
    heads: people("Social media head", [
      "Pritha Roy | AEIE, 4th year",
      "Prantik Kundu | ECE, 4th year",
    ]),
    leads: people("Social media lead", [
      "Sanjana Ganguly | ECE, 4th year",
    ]),
    members: people("Social media team", [
      "Shubhayu Sinha | ECE, 3rd year",
      "Pratyush Sarkar | ECE, 3rd year",
      "Ritrish Bhaduri | ECE, 3rd year",
      "Kaushiki Nayak | ECE, 2nd year",
      "Arya Bose | ECE, 2nd year",
      "Amit Majhumder | ECE, 2nd year",
      "Saurya Chowdhury | CSE, 3rd year",
      "Soha Alam Mondal | CSE (AIML), 3rd year",
      "Shubhangi Biswas | CE, 2nd year",
      "Aishik Banerjee | BT, 3rd year",
      "Indumoulika Ghosh | BT, 3rd year",
      "Suniska Dey | BT, 2nd year",
      "Bedantika Sadhukhan | BT, 2nd year",
      "Sagnik Dutta Mazumder | EE, 2nd year",
    ]),
  },
  {
    slug: "outreach",
    name: "Outreach and PR",
    about: "If you heard about Eclecia from a stranger, it was probably one of them.",
    heads: people("Outreach and PR head", [
      "Baidurya Lahiri | EE, 4th year",
      "Shaptarshi Das | ChE, 4th year",
    ]),
    leads: people("Outreach and PR lead", [
      "Soumyajit Giri | ECE, 4th year",
      "Soumili Ghosh | CSE, 4th year",
      "Koduru Siddhant | ChE, 4th year",
    ]),
    members: people("Outreach and PR team", [
      "Prattusha Das | BT, 2nd year",
      "Anwesha Sinha | BT, 2nd year",
      "Akash Mitra | BT, 2nd year",
      "Sarbajit Hazra | ECE, 4th year",
      "Agniva Ghosh | EE, 3rd year",
      "Manish Bera | AEIE, 3rd year",
      "Souryajit Paul | ECE, 4th year",
      "Ashmita Mazumdar | ECE, 4th year",
      "Debdeep Ghosh | CSE, 4th year",
      "Priankshu Ghosh | CE, 2nd year",
      "Sayan Bhowmick | EE, 4th year",
      "Satyam Kumar Mishra | ChE, 2nd year",
      "Swarnadeep Maji | AEIE, 3rd year",
      "Anushka Ghosh | ECE, 4th year",
    ]),
  },
  {
    slug: "production",
    name: "In-house production",
    about: "What our own students put on stage goes through them.",
    heads: people("Production head", [
      "Abhishek Raj | CSE, 4th year",
      "Debayan Bhowmik | CSE, 4th year",
    ]),
    leads: people("Production lead", [
      "Pratyush | CSE, 4th year",
      "Nitesh Yadav | CSBS, 4th year",
      "Ayush Jha | EE, 4th year",
      "Rudraneel Sarkar | ECE, 4th year",
    ]),
    members: people("Production team", [
      "Soumyadeep Jana | ME, 4th year",
      "Sohon Ganguly | CSE, 3rd year",
      "Sadhitra Mondal | CSE (AIML), 3rd year",
      "Vivek Raj | CSE (AIML), 2nd year",
      "Subhadeep Chanda | EE, 3rd year",
      "Bidhan Sureka | AEIE, 3rd year",
      "Aritra Bhunia | ECE, 2nd year",
      "Mohit Raj Kumar Tiwari | IT, 2nd year",
      "Sabyasachi Ganguli | CSE (AIML), 4th year",
      "Debanjan Das | CSE, 4th year",
    ]),
  },
  {
    slug: "decor",
    name: "Decor",
    about: "The campus will not look like this in February.",
    heads: people("Decor head", [
      "Sriza Ghosh | ChE, 4th year",
      "Debosmita Sadhukhan | IT, 4th year",
    ]),
    leads: people("Decor lead", [
      "Atif Ali Sardar | CSE, 4th year",
      "Soumili Basak | ChE, 4th year",
      "Tamojit Das | CSE, 4th year",
      "Khushi | AEIE, 4th year",
    ]),
    members: people("Decor team", [
      "Rajib Ghosh | ChE, 3rd year",
      "Mohini Prasad | AEIE, 3rd year",
      "Antarika Roy | CSE (AIML), 2nd year",
      "Sayan Manna | CSE, 3rd year",
      "Swapnanil Tripathy | CSE (DS), 2nd year",
      "Trisha Sen | BT, 3rd year",
      "Ashmika Dutta | ME, 3rd year",
      "Priyabrata Pradhan | ChE, 2nd year",
      "Ananya Nandy | BT, 2nd year",
      "Divyansi | ChE, 2nd year",
      "Tabassum Molla | EE, 2nd year",
      "Aditya Raj | AEIE, 3rd year",
    ]),
  },
  {
    slug: "hospitality",
    name: "Hospitality",
    about: "Guests, judges and artists, looked after from the gate onwards.",
    heads: people("Hospitality head", [
      "Anuska Samanta | CE, 4th year",
      "Siddhartha Das | BT, 4th year",
    ]),
    leads: people("Hospitality lead", [
      "Mikayel Afroj Baidya | BT, 4th year",
    ]),
    members: people("Hospitality team", [
      "Swetangini Nandi | AEIE, 3rd year",
      "Anneshwa Das | CSE (AIML), 3rd year",
      "Md Farhan Akhtar | CSE (AIML), 3rd year",
      "Eric Wilson Tirkey | CSE (AIML), 3rd year",
      "Kaustavi Mullick | BT, 3rd year",
      "Dhrubak Ray | ECE, 3rd year",
      "Ujan Sarkar | CSE, 3rd year",
      "Ayushmaan Chakraborty | BT, 2nd year",
      "Kabir Chaudhuri | CSBS, 2nd year",
      "Samrat Biswas | ECE, 2nd year",
      "Soham Chakraborty | ECE, 2nd year",
      "Khushboo Taparia | AEIE, 3rd year",
    ]),
  },
  {
    slug: "logistics",
    name: "Logistics",
    about: "Getting the right thing to the right place before anyone asks for it.",
    heads: people("Logistics head", [
      "Farhan Qamar | CSE (AIML), 4th year",
      "Mohit Kumar Singh | CSE (DS), 4th year",
      "Md Arshi Khan | EE, 4th year",
    ]),
    leads: people("Logistics lead", [
      "Pritam Rakshit | ECE, 4th year",
      "Mantu Yadav | CSE, 4th year",
      "Garima Tiwari | EE, 4th year",
      "Anubhav Kumar | CSE (DS), 4th year",
    ]),
    members: people("Logistics team", [
      "Vivek Kumar | CSE (AIML), 4th year",
      "Md Faizan Qamar | CSE (DS), 2nd year",
      "Sarthak Raj | CSE (DS), 2nd year",
      "Rahmat Ehsan | CSE, 2nd year",
      "Intiaz Alam | CSE, 2nd year",
      "Sourav Sen | ECE, 2nd year",
      "Kundan Kumar | CSE, 2nd year",
      "Nitin Vats | CSE (DS), 2nd year",
      "Aman Kumar | CSBS, 2nd year",
      "Ashutosh Choudhary | ECE, 2nd year",
    ]),
  },
  {
    slug: "operations",
    name: "Operations",
    about: "Keeps three days of events running at the same time.",
    heads: people("Operations head", [
      "Asmita Das | CE, 4th year",
      "Sharad Singh | EE, 4th year",
      "Sumit Ranjan | EE, 4th year",
    ]),
    leads: people("Operations lead", [
      "Nihal Kumar | CE, 4th year",
      "Yuvraj Kumar | EE, 4th year",
      "Nitish Kumar | EE, 4th year",
      "Rudrangshu Biswas | ECE, 4th year",
      "Shatakshi Ranjan | ME, 4th year",
    ]),
    members: people("Operations team", [
      "Vedant Swain | ME, 3rd year",
      "Himanshu Kumar | CE, 2nd year",
      "Aditya Raj | CSE, 3rd year",
      "Piyush Kumar Singh | ME, 2nd year",
      "Dhrubaparna Mazumder | CSBS, 3rd year",
      "Sumit Kumar Jha | CSE, 2nd year",
      "Soumit Barik | ChE, 2nd year",
      "Shrishti Majumder | BT, 2nd year",
      "Debayan Rakshit | ECE, 2nd year",
      "Yuvraj Kumar Singh | CSE, 2nd year",
      "Nishant Kumar | CSE (IoT), 2nd year",
    ]),
  },
  {
    slug: "security",
    name: "Security",
    about: "At the gate, by the stage, and awake.",
    heads: people("Security head", [
      "Happy Raj | CSE (IoT), 4th year",
      "Nitesh Vishwakarma | CE, 4th year",
    ]),
    leads: people("Security lead", [
      "Ishu Raj | ECE, 4th year",
      "Anshuman Kundu | CSE (IoT), 4th year",
      "Saurav Kumar | CE, 4th year",
      "Raunak Singh Om | CE, 4th year",
    ]),
    members: people("Security team", [
      "Anshu Raj Singh | ECE, 4th year",
      "Aditya Basu Mahto | CSE (IoT), 4th year",
      "Ankit Upadhyay | ECE, 4th year",
      "Anant Jha | CSE, 4th year",
      "Shubham Kumar | CSE, 4th year",
      "Vishwajeet Kumar | AEIE, 4th year",
      "Rohit Kumar | CSE (DS), 4th year",
      "Rahul Raj | ECE, 4th year",
      "Md Sabauzama | ME, 4th year",
      "Mrinal Raj | ME, 4th year",
      "Saraswati Sutradhar | CSE (IoT), 2nd year",
      "Chhanda Mondal | CE, 4th year",
      "Sweta Khetan | ECE, 2nd year",
      "Honey Mishra | ECE, 2nd year",
    ]),
  },
  {
    slug: "volunteers",
    name: "Volunteers",
    about: "Lost? Ask one of them.",
    heads: people("Volunteer head", [
      "Soumyadip Sarkar | CSBS, 4th year",
      "Abhinandan Kumar Rai | CSE, 4th year",
    ]),
    leads: people("Volunteer lead", [
      "Shubham Kumar Gupta | CSE, 4th year",
      "Jyotirmoy Mondal | CSE, 4th year",
      "Aruni Sharma | CSE, 4th year",
      "Aditya Rastogi | CSE, 4th year",
    ]),
    members: people("Volunteer", [
      "Divendu Shekhar | ECE, 2nd year",
      "Sahil Kumar | CE, 2nd year",
      "Sahil Kumar Sharma | CSE, 3rd year",
      "Abhilash Singh | ECE, 2nd year",
      "Abhiraj Kumar | CSE (DS), 2nd year",
      "Sujal Kumar Singh | CSE, 2nd year",
      "Subham Ghosh | EE, 3rd year",
      "Sarika Misra | CSE, 2nd year",
      "Kalapi Das | ECE, 2nd year",
      "Aysika Mishra | CSE, 2nd year",
      "Payel Mondal | ChE, 2nd year",
      "Tamojit Sarkar | AEIE, 3rd year",
      "Ankita Sarkar | CSE, 4th year",
      "Swarnapravo Tripathi | CSE (IoT), 4th year",
      "Priyanshu Kumar | CE, 4th year",
      "Abhay Kumar | ECE, 4th year",
    ]),
  },
];
