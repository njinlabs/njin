const fail = () => {
  throw new Error("ghost failed to load");
};

export default fail() as never;
