import { redirect } from "next/navigation";
import { getOptionalUserId } from "@/lib/auth";
import { LabRunner } from "./LabRunner";

export default async function LabPage() {
  if (!(await getOptionalUserId())) redirect("/");

  return (
    <>
      <h1>Double-spend lab</h1>
      <p className="lede">
        Run the broken versions from the article and watch them fail. Each run uses a throwaway
        wallet that is deleted afterwards, so your own balance is never touched.
      </p>
      <LabRunner />
    </>
  );
}
