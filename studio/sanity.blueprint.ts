import { defineBlueprint, defineDocumentFunction } from "@sanity/blueprints";

// Deploy: cd studio && npx sanity blueprints deploy (needs an organisation admin).
export default defineBlueprint({
  resources: [
    defineDocumentFunction({
      name: "unpin-others",
      src: "functions/unpin-others",
      event: {
        on: ["publish"],
        // Only ticked documents run it, so unticking the others cannot loop.
        filter:
          'sanity::dataset() == "production" && ((_type == "insights" && featured == true) || (_type == "report" && bannerPinned == true))',
        projection: "{_id, _type, _updatedAt}",
      },
    }),
  ],
});
