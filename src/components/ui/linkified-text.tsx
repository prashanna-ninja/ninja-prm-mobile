import * as React from "react";
import { Linking, Text, type TextProps } from "react-native";

import { linkify } from "@/lib/linkify";
import { openWebPage } from "@/lib/open-link";

/**
 * Free text with every email, phone number and web link made tappable:
 * email → mail app, phone → dialler, link → in-app browser.
 *
 * `linkClassName` sets the link colour. The default is the app's link orange;
 * on an orange background (outbound SMS bubble) pass something that contrasts,
 * e.g. "text-primary-foreground" — the underline still marks it as a link.
 */
export function LinkifiedText({
  children,
  linkClassName = "text-primary-strong",
  ...props
}: Omit<TextProps, "children"> & {
  children: string;
  className?: string;
  linkClassName?: string;
}) {
  const parts = React.useMemo(() => linkify(children), [children]);

  return (
    <Text {...props}>
      {parts.map((p, i) =>
        p.type === "text" ? (
          p.text
        ) : (
          <Text
            key={i}
            accessibilityRole="link"
            onPress={() =>
              p.kind === "url"
                ? void openWebPage(p.href)
                : void Linking.openURL(p.href).catch(() => {})
            }
            className={`underline ${linkClassName}`}
          >
            {p.text}
          </Text>
        ),
      )}
    </Text>
  );
}
