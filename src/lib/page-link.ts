/** Links the owner gives to a banner or button: a page of this site, or an https:// address. */
export const isPageLink = (v: string): boolean => /^\/(?!\/)[^\s"'<>\\]*$/.test(v) || /^#[\w-]+$/.test(v) || /^https:\/\/[^\s"'<>\\]+$/i.test(v);

/** A trip's booking box, with its dates and seats in view. */
export const tripBookingLink = (slug: string): string => `/trips/${slug}#book`;
