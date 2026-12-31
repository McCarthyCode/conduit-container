from rest_framework.renderers import JSONRenderer


class ConduitJSONRenderer(JSONRenderer):
    """
    Wrap a response in the key the RealWorld spec gives it. Subclasses set the
    labels: `object_label` for one object, `pagination_object_label` for a
    list, and `pagination_count_label` for the total of a paginated list.
    """
    charset = 'utf-8'
    object_label = None
    pagination_object_label = None
    pagination_count_label = None

    def render(self, data, media_type=None, renderer_context=None):
        response = (renderer_context or {}).get('response')
        is_error = response is not None and response.exception

        # Errors already have their `errors` key, and a 204 has no body.
        if data is not None and not is_error:
            data = self.wrap(data)

        return super().render(data, media_type, renderer_context)

    def wrap(self, data):
        if isinstance(data, list):
            return {self.pagination_object_label: data}

        if 'results' in data:
            return {
                self.pagination_object_label: data['results'],
                self.pagination_count_label: data['count'],
            }

        return {self.object_label: data}
