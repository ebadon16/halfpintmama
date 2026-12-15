// Rest & Rise on Amazon (hardcover, ISBN 979-8998062704, found Dec 15 2026).
// One source for the review link: the review email and the /review redirect
// in next.config.ts both read it. No imports here, so next.config can load it.
export const AMAZON_ASIN = "B0HSMS13P9";
export const AMAZON_PRODUCT_URL = `https://www.amazon.com/dp/${AMAZON_ASIN}`;
// Opens Amazon's review form for the book (Amazon asks the reader to sign in first).
export const AMAZON_REVIEW_URL = `https://www.amazon.com/review/create-review?asin=${AMAZON_ASIN}`;
