import Head from "next/head";
import dynamic from "next/dynamic";
import { canonicalRedirect } from "@/lib/auth";

// Guest mode: no account, YouTube Music search, the music video plays the song. Client-only render:
// Experience switches the (module-singleton) store into guest mode, which must never happen on the
// server, where one store serves every request.
const Experience = dynamic(() => import("@/components/experience"), { ssr: false });

export default function YouTube() {
  return (
    <>
      <Head>
        <title>Musify — YouTube Music</title>
      </Head>
      <Experience source="youtube" />
    </>
  );
}

// Same host as the rest of the app (dev: 127.0.0.1), so the video relay setup holds.
export const getServerSideProps = (context) => canonicalRedirect(context) ?? { props: {} };
