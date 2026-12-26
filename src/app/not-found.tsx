import { PublicPage } from "@/components/public-page";
import { LinkButton } from "@/components/ui";
export default function NotFound() { return <PublicPage title="Page not found" intro="This address does not exist. Use the links below, or go back to the start."><LinkButton href="/" variant="primary">Go to the home page</LinkButton></PublicPage>; }
