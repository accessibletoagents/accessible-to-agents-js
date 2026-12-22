// @mixmark-io/domino ships without types: just the one function used here.
declare module '@mixmark-io/domino' {
  const domino: {
    /** Parses a whole HTML page into a standard DOM Document. */
    createDocument(html: string): Document;
  };
  export default domino;
}
