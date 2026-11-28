export const Platform = {
  OS: "ios" as const,
  select<T>(specifics: {
    readonly ios?: T;
    readonly android?: T;
    readonly default?: T;
  }): T | undefined {
    return specifics.ios ?? specifics.default;
  },
};

export default {
  Platform,
};
